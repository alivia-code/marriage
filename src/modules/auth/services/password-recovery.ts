import { createHash, randomBytes } from "node:crypto";
import { env } from "@/config/env";
import { sendEmail } from "@/integrations/resend/client";
import { AccountModel } from "@/server/db/models/account";
import { PasswordResetTokenModel } from "@/server/db/models/password-reset-token";
import { ApiError } from "@/server/errors/api-error";
import { workspaceInvitationReturnPath } from "@/modules/auth/workspace-invitation-return";

export async function emailPasswordResetIfActive(email: string, returnTo?: string) {
  try {
    const account = await AccountModel.findOne({ email, accountStatus: "ACTIVE" }).select("_id").lean();
    if (!account) return;

    const token = randomBytes(32).toString("base64url");
    await PasswordResetTokenModel.create({
      accountId: account._id,
      email,
      tokenHash: createHash("sha256").update(token).digest("hex"),
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    });
    // Keep prior links usable if a new email is delayed or fails. A completed reset revokes all of them.
    const url = new URL(`/reset-password/${token}`, env.NEXT_PUBLIC_APP_URL);
    const invitation = workspaceInvitationReturnPath(returnTo);
    if (invitation) url.searchParams.set("return_to", invitation);
    await sendEmail({
      to: email,
      subject: "Reset your Make My Marriage password",
      html: `<p>A password reset was requested for your account.</p><p><a href="${url}">Reset your password</a></p><p>This one-time link expires in 30 minutes. If you did not request this, ignore this email.</p>`,
      text: `Reset your Make My Marriage password using this one-time link: ${url}. It expires in 30 minutes. If you did not request this, ignore this email.`,
    });
  } catch (error) {
    console.warn("Password recovery email could not be completed", { code: error instanceof ApiError ? error.code : "PASSWORD_RECOVERY_ERROR" });
  }
}
