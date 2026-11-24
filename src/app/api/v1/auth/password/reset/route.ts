import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, createSession, enforceAuthRateLimit } from "@/server/auth/session";
import { connectToDatabase } from "@/server/db/mongodb";
import { errorResponse } from "@/server/errors/api-error";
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
    if ("phoneNumber" in input) {
      await enforceAuthRateLimit(request, "recovery-code", "network", 25);
      await enforceAuthRateLimit(request, "recovery-code", input.phoneNumber, 5, "identifier");
    } else {
      await enforceAuthRateLimit(request, "password-reset", input.token, 5);
    }
    const { accountId, recoveryCode } = await resetAccountPassword(input, input.password);
    const returnTo = workspaceInvitationReturnPath(input.returnTo);
    const response = NextResponse.json({ success: true, message: "Password reset successfully", data: {
      returnTo, ...(recoveryCode ? { recoveryCode } : {}),
    } }, { headers: { "Cache-Control": "private, no-store" } });
    await createSession(accountId.toString(), response);
    return response;
  } catch (error) { return errorResponse(error); }
}
