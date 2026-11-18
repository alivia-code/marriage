import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { env } from "@/config/env";
import { sendWeddingInvitationEmail } from "@/integrations/resend/client";
import { invitationTokenHash } from "@/modules/invitations/services/guest-invitation";
import { requireWeddingAdmin } from "@/modules/website/services/website-access";
import { GuestModel } from "@/server/db/models/guest";
import { GuestInvitationModel } from "@/server/db/models/guest-invitation";
import { WeddingModel } from "@/server/db/models/wedding";
import { assertSameOrigin, enforceAuthRateLimit } from "@/server/auth/session";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";

const schema = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) });

export async function POST(request: NextRequest, { params }: { params: Promise<{ weddingId: string; invitationId: string }> }) {
  try {
    assertSameOrigin(request);
    const { weddingId, invitationId } = await params;
    const { account } = await requireWeddingAdmin(request, weddingId);
    await enforceAuthRateLimit(request, "admin-invite", `${account._id}:${invitationId}`, 5);
    if (!Types.ObjectId.isValid(invitationId)) throw new ApiError({ code: "NOT_FOUND", message: "Invitation not found.", status: 404 });
    const { token } = schema.parse(await readJson(request));
    const invitation = await GuestInvitationModel.findOne({ _id: invitationId, weddingId, tokenHash: invitationTokenHash(token), status: { $in: ["APPROVED", "SENT"] }, expiresAt: { $gt: new Date() } }).select("guestIds status").lean();
    if (!invitation) throw new ApiError({ code: "INVITATION_NOT_FOUND", message: "Approved invitation link not found or expired.", status: 404 });
    if (!env.RESEND_API_KEY || !env.RESEND_FROM_EMAIL) throw new ApiError({ code: "EMAIL_NOT_CONFIGURED", message: "Resend email delivery is not configured. Copy and share the approved link manually.", status: 503 });
    const [wedding, guests] = await Promise.all([
      WeddingModel.findOne({ _id: weddingId, status: "ACTIVE" }).select("weddingTitle").lean(),
      GuestModel.find({ weddingId, _id: { $in: invitation.guestIds } }).select("email").lean(),
    ]);
    if (!wedding) throw new ApiError({ code: "NOT_FOUND", message: "Wedding not found.", status: 404 });
    const recipients = [...new Set(guests.flatMap((guest) => guest.email?.trim().toLowerCase() ? [guest.email.trim().toLowerCase()] : []))];
    if (!recipients.length) throw new ApiError({ code: "RECIPIENT_EMAIL_REQUIRED", message: "Add an email address to at least one invited guest before sending.", status: 422 });
    if (recipients.length > 50) throw new ApiError({ code: "TOO_MANY_RECIPIENTS", message: "Split this invitation into groups of 50 email recipients or fewer.", status: 422 });
    const results = await Promise.allSettled(recipients.map((to) => sendWeddingInvitationEmail({ to, weddingTitle: wedding.weddingTitle, invitationUrl: `${(env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin).replace(/\/$/, "")}/wedding-invitation/${token}` })));
    const sentCount = results.filter((result) => result.status === "fulfilled").length;
    const failedCount = results.length - sentCount;
    if (sentCount) await GuestInvitationModel.updateOne({ _id: invitationId, weddingId, tokenHash: invitationTokenHash(token), status: { $in: ["APPROVED", "SENT"] } }, { $set: { status: "SENT", sentAt: new Date() } });
    return NextResponse.json({ success: true, message: "Invitation email delivery attempted.", data: { recipientCount: recipients.length, sentCount, failedCount, status: sentCount ? "SENT" : invitation.status } });
  } catch (error) { return errorResponse(error); }
}
