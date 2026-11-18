import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { assertSameOrigin } from "@/server/auth/session";
import { env } from "@/config/env";
import { GuestInvitationModel } from "@/server/db/models/guest-invitation";
import { WeddingEventModel } from "@/server/db/models/wedding-event";
import { WeddingModel } from "@/server/db/models/wedding";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { requireWeddingAdmin } from "@/modules/website/services/website-access";
import { invitationTokenHash, issueInvitationToken } from "@/modules/invitations/services/guest-invitation";

export async function POST(request: NextRequest, { params }: { params: Promise<{ weddingId: string; invitationId: string }> }) {
  try {
    assertSameOrigin(request);
    const { weddingId, invitationId } = await params;
    const { account } = await requireWeddingAdmin(request, weddingId);
    if (!(await WeddingModel.exists({ _id: weddingId, status: "ACTIVE", websiteVisibility: "PUBLIC" }))) throw new ApiError({ code: "WEBSITE_NOT_PUBLIC", message: "Publish the wedding website before approving guest invitations.", status: 409 });
    if (!Types.ObjectId.isValid(invitationId)) throw new ApiError({ code: "NOT_FOUND", message: "Invitation not found.", status: 404 });
    const invitation = await GuestInvitationModel.findOne({ _id: invitationId, weddingId, status: "PENDING_APPROVAL" });
    if (!invitation) throw new ApiError({ code: "NOT_FOUND", message: "Pending invitation not found.", status: 404 });
    const events = await WeddingEventModel.find({ weddingId, eventKey: { $in: invitation.eventIds }, isPublished: true }).select("publishedData").lean();
    if (events.length !== invitation.eventIds.length) throw new ApiError({ code: "INVITATION_EVENTS_CHANGED", message: "One or more invited events are no longer published.", status: 409 });
    const latestEventEnd = Math.max(...events.map((event) => new Date(`${event.publishedData!.date}T23:59:59Z`).getTime()));
    const expiresAt = new Date(Math.max(latestEventEnd + 30 * 24 * 60 * 60 * 1000, Date.now() + 30 * 24 * 60 * 60 * 1000));
    const token = issueInvitationToken();
    invitation.status = "APPROVED";
    invitation.approvedBy = account._id;
    invitation.approvedAt = new Date();
    invitation.expiresAt = expiresAt;
    invitation.tokenHash = invitationTokenHash(token);
    await invitation.save();
    const baseUrl = (env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin).replace(/\/$/, "");
    const shareUrl = `${baseUrl}/wedding-invitation/${token}`;
    return NextResponse.json({
      success: true,
      message: "Invitation approved. Choose whether to send it by email or share its secure link manually.",
      data: { invitationId: invitation.id, shareUrl, expiresAt },
    });
  } catch (error) { return errorResponse(error); }
}
