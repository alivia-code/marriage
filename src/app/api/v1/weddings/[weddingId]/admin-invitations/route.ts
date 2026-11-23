import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { env } from "@/config/env";
import { sendMemberInvitationEmail } from "@/integrations/resend/client";
import { memberRoleLabel, memberRoles } from "@/modules/members/roles";
import { createMemberInvitation, listMemberInvitations } from "@/modules/members/service";
import { requireWeddingAdmin } from "@/modules/website/services/website-access";
import { WeddingModel } from "@/server/db/models/wedding";
import { assertSameOrigin, enforceAuthRateLimit } from "@/server/auth/session";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";

type RouteProps = { params: Promise<{ weddingId: string }> };
const schema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  role: z.enum(memberRoles).default("ADMIN"),
  delivery: z.enum(["EMAIL", "LINK"]).default("EMAIL"),
});
const privateHeaders = { "Cache-Control": "private, no-store" };

export async function GET(request: NextRequest, { params }: RouteProps) {
  try {
    const { weddingId } = await params;
    const access = await requireWeddingAdmin(request, weddingId);
    const invitations = await listMemberInvitations(access.weddingId);
    return NextResponse.json({ success: true, data: { invitations } }, { headers: privateHeaders });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: NextRequest, { params }: RouteProps) {
  try {
    assertSameOrigin(request);
    const { weddingId } = await params;
    const { account, accountId, weddingId: id } = await requireWeddingAdmin(request, weddingId);
    const { email, role, delivery } = schema.parse(await readJson(request));
    if (email === account.email?.toLowerCase()) throw new ApiError({ code: "SELF_INVITE", message: "Enter the email address of the person you want to invite.", status: 422 });
    await enforceAuthRateLimit(request, "admin-invite", "create:" + weddingId + ":" + accountId, 20);
    await enforceAuthRateLimit(request, "admin-invite", "recipient:" + email, 5);
    const wedding = await WeddingModel.findOne({ _id: id, status: "ACTIVE" }).select("weddingTitle").lean();
    if (!wedding) throw new ApiError({ code: "NOT_FOUND", message: "Wedding not found.", status: 404 });
    const { invitationId, token, expiresAt } = await createMemberInvitation(id, accountId, email, role);
    const invitationUrl = new URL("/wedding-admin-invitation/" + token, env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin).href;
    let emailSent = false;
    let emailFailed = false;
    if (delivery === "EMAIL" && env.RESEND_API_KEY && env.RESEND_FROM_EMAIL) {
      try {
        await sendMemberInvitationEmail({ to: email, role: memberRoleLabel[role], weddingTitle: wedding.weddingTitle, invitationUrl });
        emailSent = true;
      } catch { emailFailed = true; }
    }
    const message = emailSent ? "Invitation accepted for email delivery." : emailFailed ? "Email delivery could not be confirmed. You can copy the secure link." : "Invitation link created.";
    return NextResponse.json({ success: true, message, data: { invitationId, invitationUrl, emailSent, emailFailed, expiresAt } }, { status: 201, headers: privateHeaders });
  } catch (error) { return errorResponse(error); }
}
