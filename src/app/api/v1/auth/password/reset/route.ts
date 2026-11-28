import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { z } from "zod";
import { assertSameOrigin, createSession, enforceAuthRateLimit } from "@/server/auth/session";
import { connectToDatabase } from "@/server/db/mongodb";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { PasswordResetTokenModel } from "@/server/db/models/password-reset-token";
import { readJson } from "@/server/http/read-json";
import { workspaceInvitationReturnPath } from "@/modules/auth/workspace-invitation-return";
import { recoveryCodeSchema, recoveryPhoneSchema } from "@/modules/auth/services/recovery-code";
import { resetAccountPassword } from "@/modules/auth/services/reset-account-password";

const passwordFields = { password: z.string().min(12).max(128), confirmPassword: z.string(), returnTo: z.string().max(100).optional() };
const schema = z.union([
  z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/), ...passwordFields }),
  z.object({ phoneNumber: recoveryPhoneSchema, recoveryCode: recoveryCodeSchema, ...passwordFields }),
]).refine((value) => value.password === value.confirmPassword, { path: ["confirmPassword"], message: "Passwords must match." });

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const input = schema.parse(await readJson(request));
    await connectToDatabase();
    await enforceAuthRateLimit(request, "password-reset", "", 25, "ip");
    let result;
    if ("phoneNumber" in input) {
      await enforceAuthRateLimit(request, "recovery-code", input.phoneNumber, 5, "identifier");
      result = await resetAccountPassword(input, input.password);
    } else {
      const tokenHash = createHash("sha256").update(input.token).digest("hex");
      const token = await PasswordResetTokenModel.findOne({ tokenHash, usedAt: null, expiresAt: { $gt: new Date() } }).select("accountId email").lean();
      if (!token?.email) throw new ApiError({ code: "RESET_LINK_INVALID", message: "This password reset link is invalid, expired, or already used.", status: 400 });
      await enforceAuthRateLimit(request, "password-reset", token.accountId.toString(), 5, "identifier");
      result = await resetAccountPassword({ tokenHash }, input.password);
    }
    const { accountId, authVersion, recoveryCode } = result;
    const returnTo = workspaceInvitationReturnPath(input.returnTo);
    const response = NextResponse.json({ success: true, message: "Password reset successfully", data: {
      returnTo, ...(recoveryCode ? { recoveryCode } : {}),
    } }, { headers: { "Cache-Control": "private, no-store" } });
    await createSession(accountId.toString(), authVersion, response);
    return response;
  } catch (error) { return errorResponse(error); }
}
