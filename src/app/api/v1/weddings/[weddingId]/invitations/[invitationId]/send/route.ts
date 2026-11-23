import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { env } from "@/config/env";
import { sendWeddingInvitationEmails } from "@/integrations/resend/client";
import { invitationTokenHash } from "@/modules/invitations/services/guest-invitation";
import { requireWeddingAdmin } from "@/modules/website/services/website-access";
import { loadGuestEmailApproval, withGuestDeliveryGuard } from "@/modules/invitations/services/guest-delivery";
import { GuestInvitationModel } from "@/server/db/models/guest-invitation";
import { WeddingModel } from "@/server/db/models/wedding";
import { assertSameOrigin, enforceAuthRateLimit } from "@/server/auth/session";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";

const schema = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) });

export async function POST(request: NextRequest, { params }: { params: Promise<{ weddingId: string; invitationId: string }> }) {
  let lease: { weddingId: string; id: string } | undefined;
  try {
    assertSameOrigin(request);
    const { weddingId, invitationId } = await params;
    const { account } = await requireWeddingAdmin(request, weddingId);
    await enforceAuthRateLimit(request, "admin-invite", `${account._id}:${invitationId}`, 5);
    if (!Types.ObjectId.isValid(invitationId)) throw new ApiError({ code: "NOT_FOUND", message: "Invitation not found.", status: 404 });
    const { token } = schema.parse(await readJson(request));
    if (!env.RESEND_API_KEY || !env.RESEND_FROM_EMAIL) throw new ApiError({ code: "EMAIL_NOT_CONFIGURED", message: "Resend email delivery is not configured. Copy and share the approved link manually.", status: 503 });
    const id = randomUUID();
    const link = { _id: invitationId, weddingId, tokenHash: invitationTokenHash(token) };
    const { recipients, weddingTitle } = await withGuestDeliveryGuard(weddingId, async (session) => {
      const invitation = await GuestInvitationModel.findOne({
        ...link, status: { $in: ["APPROVED", "SENT"] }, expiresAt: { $gt: new Date() },
      }).select("guestIds +approvedEmailFingerprint +approvedEmails").session(session).lean();
      if (!invitation) throw new ApiError({ code: "INVITATION_NOT_FOUND", message: "Approved invitation link not found or expired.", status: 404 });
      const current = await loadGuestEmailApproval(weddingId, invitation.guestIds, session);
      const recipients = invitation.approvedEmails;
      if (!recipients || invitation.approvedEmailFingerprint !== current.fingerprint) {
        throw new ApiError({ code: "RECIPIENT_REAPPROVAL_REQUIRED", message: "Review and approve the current recipient addresses before sending.", status: 409 });
      }
      if (!recipients.length) throw new ApiError({ code: "RECIPIENT_EMAIL_REQUIRED", message: "Add an email address to an invited guest, then approve the addresses before sending.", status: 422 });
      if (recipients.length > 50) throw new ApiError({ code: "TOO_MANY_RECIPIENTS", message: "Split this invitation into groups of 50 email recipients or fewer.", status: 422 });
      // The provider's bounded retry window is shorter than this lease.
      const wedding = await WeddingModel.findOneAndUpdate({ _id: weddingId, status: "ACTIVE" },
        { $set: { invitationEmailLease: { id, until: new Date(Date.now() + 60_000) } } },
        { session, timestamps: false }).select("weddingTitle").lean();
      if (!wedding) throw new ApiError({ code: "NOT_FOUND", message: "Wedding not found.", status: 404 });
      return { recipients, weddingTitle: wedding.weddingTitle };
    });
    lease = { weddingId, id };
    const invitationUrl = new URL(`/wedding-invitation/${token}`, env.NEXT_PUBLIC_APP_URL).toString();
    try {
      await sendWeddingInvitationEmails({ recipients, weddingTitle, invitationUrl });
    } catch (error) {
      if (error instanceof ApiError && error.code === "EMAIL_DELIVERY_FAILED") {
        throw new ApiError({ code: error.code, message: "Could not confirm that Resend accepted the invitation emails. Retry or share the secure link manually.", status: error.status });
      }
      throw error;
    }
    const sent = await GuestInvitationModel.updateOne({ ...link, status: "APPROVED" }, { $set: { status: "SENT", sentAt: new Date() } });
    if (!sent.matchedCount && !await GuestInvitationModel.exists({ ...link, status: "SENT" })) {
      throw new ApiError({ code: "INVITATION_LINK_CHANGED", message: "The link changed while sending. The email may contain an outdated link. Check the current invitation before sharing it.", status: 409 });
    }
    return NextResponse.json({ success: true, message: "Invitation emails accepted for delivery.", data: { recipientCount: recipients.length, sentCount: recipients.length, failedCount: 0, status: "SENT" } });
  } catch (error) { return errorResponse(error); }
  finally {
    if (lease) await WeddingModel.updateOne({ _id: lease.weddingId, "invitationEmailLease.id": lease.id },
      { $unset: { invitationEmailLease: 1 } }, { timestamps: false }).catch(() => {
      console.warn("Could not release the invitation email lease. It will expire.");
    });
  }
}
