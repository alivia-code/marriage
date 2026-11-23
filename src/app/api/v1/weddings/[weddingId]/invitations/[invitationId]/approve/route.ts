import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { Types, type ClientSession } from "mongoose";
import { z } from "zod";
import { env } from "@/config/env";
import { loadGuestEmailApproval, withGuestDeliveryGuard } from "@/modules/invitations/services/guest-delivery";
import { invitationTokenHash, issueInvitationToken } from "@/modules/invitations/services/guest-invitation";
import { requireWeddingAdmin } from "@/modules/website/services/website-access";
import { assertSameOrigin } from "@/server/auth/session";
import { GuestInvitationModel } from "@/server/db/models/guest-invitation";
import { WeddingEventModel } from "@/server/db/models/wedding-event";
import { WeddingModel } from "@/server/db/models/wedding";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";

type RouteProps = { params: Promise<{ weddingId: string; invitationId: string }> };
const schema = z.object({ review: z.string().regex(/^[a-f0-9]{64}$/), token: z.string().regex(/^[A-Za-z0-9_-]{43}$/).optional() });
const headers = { "Cache-Control": "private, no-store" };

async function getReview(weddingId: string, invitationId: string, session?: ClientSession) {
  if (!Types.ObjectId.isValid(invitationId)) throw new ApiError({ code: "NOT_FOUND", message: "Invitation not found.", status: 404 });
  const invitation = await GuestInvitationModel.findOne({
    _id: invitationId, weddingId,
    $or: [{ status: "PENDING_APPROVAL" }, { status: { $in: ["APPROVED", "SENT"] }, expiresAt: { $gt: new Date() } }],
  }).select("guestIds eventIds status expiresAt +tokenHash").session(session ?? null).lean();
  if (!invitation) throw new ApiError({ code: "NOT_FOUND", message: "An invitation awaiting approval or an active link is required.", status: 404 });
  const approval = await loadGuestEmailApproval(weddingId, invitation.guestIds, session);
  const review = createHash("sha256").update(JSON.stringify([invitationId, invitation.status, invitation.tokenHash, approval.fingerprint])).digest("hex");
  return { invitation, approval, review };
}

export async function GET(request: NextRequest, { params }: RouteProps) {
  try {
    const { weddingId, invitationId } = await params;
    await requireWeddingAdmin(request, weddingId);
    const { invitation, approval, review } = await getReview(weddingId, invitationId);
    const token = request.headers.get("X-Invitation-Link-Token");
    const replacesLink = invitation.status !== "PENDING_APPROVAL" && (!token || invitationTokenHash(token) !== invitation.tokenHash);
    return NextResponse.json({ success: true, data: { review, recipients: approval.recipients, replacesLink } }, { headers });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: NextRequest, { params }: RouteProps) {
  try {
    assertSameOrigin(request);
    const { weddingId, invitationId } = await params;
    const { account } = await requireWeddingAdmin(request, weddingId);
    const input = schema.parse(await readJson(request));
    const result = await withGuestDeliveryGuard(weddingId, async (session) => {
      const { invitation, approval, review } = await getReview(weddingId, invitationId, session);
      if (input.review !== review || (input.token && invitationTokenHash(input.token) !== invitation.tokenHash)) {
        throw new ApiError({ code: "INVITATION_REVIEW_CHANGED", message: "The invitation or recipient addresses changed. Review the current addresses before approving.", status: 409 });
      }
      if (!approval.recipients.length) throw new ApiError({ code: "RECIPIENT_EMPTY", message: "This invitation has no active guests.", status: 409 });
      let expiresAt = invitation.expiresAt;
      if (invitation.status === "PENDING_APPROVAL") {
        if (!await WeddingModel.exists({ _id: weddingId, status: "ACTIVE", websiteVisibility: "PUBLIC" }).session(session)) {
          throw new ApiError({ code: "WEBSITE_NOT_PUBLIC", message: "Publish the wedding website before approving guest invitations.", status: 409 });
        }
        const events = await WeddingEventModel.find({ weddingId, eventKey: { $in: invitation.eventIds }, isPublished: true }).select("publishedData").session(session).lean();
        if (events.length !== invitation.eventIds.length) throw new ApiError({ code: "INVITATION_EVENTS_CHANGED", message: "One or more invited events are no longer published.", status: 409 });
        const latestEventEnd = Math.max(...events.map((event) => new Date(event.publishedData!.date + "T23:59:59Z").getTime()));
        expiresAt = new Date(Math.max(latestEventEnd, Date.now()) + 30 * 24 * 60 * 60 * 1000);
      }
      const token = input.token ?? issueInvitationToken();
      const updated = await GuestInvitationModel.updateOne({ _id: invitationId, weddingId, status: invitation.status }, {
        $set: { status: "APPROVED", approvedBy: account._id, approvedAt: new Date(), expiresAt,
          tokenHash: invitationTokenHash(token), approvedEmailFingerprint: approval.fingerprint, approvedEmails: approval.emails },
      }, { session });
      if (!updated.matchedCount) throw new ApiError({ code: "INVITATION_REVIEW_CHANGED", message: "The invitation changed. Review it again.", status: 409 });
      return { token, expiresAt };
    });
    const shareUrl = new URL("/wedding-invitation/" + result.token, env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin).href;
    return NextResponse.json({ success: true, message: "Invitation approved.", data: { invitationId, shareUrl, expiresAt: result.expiresAt } }, { headers });
  } catch (error) { return errorResponse(error); }
}
