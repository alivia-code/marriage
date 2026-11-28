import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { env } from "@/config/env";
import { emailPasswordResetIfActive } from "@/modules/auth/services/password-recovery";
import { assertSameOrigin, enforceAuthRateLimit } from "@/server/auth/session";
import { connectToDatabase } from "@/server/db/mongodb";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";

const schema = z.object({ identifier: z.string().trim().min(1).max(254), returnTo: z.string().max(100).optional() });

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    if (!env.RESEND_API_KEY || !env.RESEND_FROM_EMAIL) throw new ApiError({ code: "EMAIL_NOT_CONFIGURED", message: "Password recovery email is not configured.", status: 503 });
    const { identifier, returnTo } = schema.parse(await readJson(request));
    const isEmail = identifier.includes("@");
    if (!isEmail) throw new ApiError({ code: "PHONE_RECOVERY_NOT_CONFIGURED", message: "Phone-based password recovery requires a configured mobile OTP provider.", status: 503 });
    const email = z.string().email().max(254).parse(identifier).toLowerCase();
    await connectToDatabase();
    await enforceAuthRateLimit(request, "password-reset-request", "", 20, "ip");
    await enforceAuthRateLimit(request, "password-reset-request", email, 5, "identifier");
    after(() => emailPasswordResetIfActive(email, returnTo));
    return NextResponse.json({ success: true, message: "If an active account uses that email, we’ll send password reset instructions.", data: {} });
  } catch (error) { return errorResponse(error); }
}
