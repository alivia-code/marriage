import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { env } from "@/config/env";
import { sendEmail } from "@/integrations/resend/client";
import { requireWeddingAdmin } from "@/modules/website/services/website-access";
import { AccountModel } from "@/server/db/models/account";
import { WeddingAdminInvitationModel } from "@/server/db/models/wedding-admin-invitation";
import { WeddingMemberModel } from "@/server/db/models/wedding-member";
import { WeddingModel } from "@/server/db/models/wedding";
import { assertSameOrigin, enforceAuthRateLimit } from "@/server/auth/session";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";

const schema = z.object({ email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()) });
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function GET(request: NextRequest, { params }: { params: Promise<{ weddingId: string }> }) {
  try {
    const { weddingId } = await params;
    await requireWeddingAdmin(request, weddingId);
    const invitations = await WeddingAdminInvitationModel.find({ weddingId }).sort({ createdAt: -1 }).select("invitedEmail status expiresAt createdAt acceptedAt").lean();
    return NextResponse.json({ success: true, message: "Partner invitations loaded", data: { invitations } });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ weddingId: string }> }) {
  try {
    assertSameOrigin(request);
    const { weddingId } = await params;
    const { account, accountId } = await requireWeddingAdmin(request, weddingId);
    const input = schema.parse(await readJson(request));
    await enforceAuthRateLimit(request, "admin-invite", input.email, 5);
    if (input.email === account.email?.toLowerCase()) throw new ApiError({ code: "SELF_INVITE", message: "Use your partner's email address.", status: 422 });
    const accountForEmail = await AccountModel.findOne({ email: input.email, accountStatus: "ACTIVE" }).select("_id").lean();
    if (accountForEmail && await WeddingMemberModel.exists({ accountId: accountForEmail._id, membershipStatus: "ACTIVE" })) {
      throw new ApiError({ code: "ACCOUNT_ALREADY_IN_WEDDING", message: "That account already belongs to an active wedding.", status: 409 });
    }
    await WeddingAdminInvitationModel.updateMany({ weddingId, invitedEmail: input.email, status: "PENDING" }, { $set: { status: "REVOKED" } });
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const invitation = await WeddingAdminInvitationModel.create({ weddingId, invitedEmail: input.email, tokenHash: hashToken(token), expiresAt, invitedBy: accountId, status: "PENDING" });
    const baseUrl = (env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin).replace(/\/$/, "");
    const invitationUrl = `${baseUrl}/wedding-admin-invitation/${token}`;
    let emailSent = false;
    let emailFailed = false;
    if (env.RESEND_API_KEY && env.RESEND_FROM_EMAIL) {
      try {
        const wedding = await WeddingModel.findById(weddingId).select("weddingTitle").lean();
        if (!wedding) throw new ApiError({ code: "NOT_FOUND", message: "Wedding not found.", status: 404 });
        const title = wedding.weddingTitle.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ?? character);
        const url = invitationUrl.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
        await sendEmail({ to: input.email, subject: `Join ${wedding.weddingTitle} as a wedding Admin`, html: `<p>You have been invited to manage ${title} with your partner.</p><p><a href="${url}">Accept the Admin invitation</a></p><p>This link expires in seven days.</p>`, text: `You have been invited to manage ${wedding.weddingTitle} with your partner. Accept here: ${invitationUrl}. This link expires in seven days.` });
        emailSent = true;
      } catch { emailFailed = true; }
    }
    return NextResponse.json({ success: true, message: emailSent ? "Partner invitation sent by email." : emailFailed ? "Email delivery failed. Copy and share the secure invitation link manually." : "Partner invitation created. Share its secure link manually.", data: { invitationId: invitation.id, invitationUrl, emailSent, emailFailed, expiresAt } }, { status: 201 });
  } catch (error) { return errorResponse(error); }
}
