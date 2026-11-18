import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { env } from "@/config/env";
import { sendEmail } from "@/integrations/resend/client";
import { assertSameOrigin, enforceAuthRateLimit } from "@/server/auth/session";
import { connectToDatabase } from "@/server/db/mongodb";
import { AccountModel } from "@/server/db/models/account";
import { PasswordResetTokenModel } from "@/server/db/models/password-reset-token";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";

const schema = z.object({ identifier: z.string().trim().min(1).max(254) });
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    if (!env.RESEND_API_KEY || !env.RESEND_FROM_EMAIL) throw new ApiError({ code: "EMAIL_NOT_CONFIGURED", message: "Password recovery email is not configured.", status: 503 });
    const { identifier } = schema.parse(await readJson(request));
    const isEmail = identifier.includes("@");
    if (!isEmail) throw new ApiError({ code: "PHONE_RECOVERY_NOT_CONFIGURED", message: "Phone-based password recovery requires a configured mobile OTP provider.", status: 503 });
    const email = z.string().email().max(254).parse(identifier).toLowerCase();
    await connectToDatabase();
    await enforceAuthRateLimit(request, "password-reset", email, 5);
    const account = await AccountModel.findOne({ email, accountStatus: "ACTIVE" }).select("_id").lean();
    if (account) {
      const token = randomBytes(32).toString("base64url");
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
      await PasswordResetTokenModel.updateMany({ accountId: account._id, usedAt: null }, { $set: { usedAt: new Date() } });
      await PasswordResetTokenModel.create({ accountId: account._id, tokenHash: hashToken(token), expiresAt });
      const baseUrl = (env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin).replace(/\/$/, "");
      const resetUrl = `${baseUrl}/reset-password/${token}`;
      try {
        await sendEmail({ to: email, subject: "Reset your Make My Marriage password", html: `<p>A password reset was requested for your account.</p><p><a href="${resetUrl}">Reset your password</a></p><p>This one-time link expires in 30 minutes. If you did not request this, ignore this email.</p>`, text: `Reset your Make My Marriage password using this one-time link: ${resetUrl}. It expires in 30 minutes. If you did not request this, ignore this email.` });
      } catch (error) {
        if (process.env.NODE_ENV !== "production") console.error("Password reset email delivery failed", error);
      }
    }
    return NextResponse.json({ success: true, message: "If an active account uses that email and email delivery succeeds, password reset instructions will be sent.", data: {} });
  } catch (error) { return errorResponse(error); }
}
