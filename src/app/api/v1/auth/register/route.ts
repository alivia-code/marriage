import argon2 from "argon2";
import { z } from "zod";
import { NextResponse } from "next/server";
import { connectToDatabase } from "@/server/db/mongodb";
import { AccountModel } from "@/server/db/models/account";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { assertSameOrigin, createSession, enforceAuthRateLimit } from "@/server/auth/session";
import { readJson } from "@/server/http/read-json";
import { issueRecoveryCode } from "@/modules/auth/services/recovery-code";

const registerSchema = z.object({
  fullName: z.string().trim().min(1).max(120),
  phoneNumber: z.string().trim().regex(/^\+[1-9]\d{7,14}$/),
  email: z.union([z.string().trim().email().max(254), z.literal("")]).optional(),
  password: z.string().min(12).max(128),
  confirmPassword: z.string(),
}).refine((value) => value.password === value.confirmPassword, { path: ["confirmPassword"], message: "Passwords must match." });

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const input = registerSchema.parse(await readJson(request));
    await connectToDatabase();
    await enforceAuthRateLimit(request, "register", "", 20, "ip");
    await enforceAuthRateLimit(request, "register", input.phoneNumber, 5, "identifier");
    const email = input.email?.toLowerCase() || undefined;
    if (email) await enforceAuthRateLimit(request, "register", email, 5, "identifier");
    const collision = await AccountModel.exists({ $or: [{ phoneNumber: input.phoneNumber }, ...(email ? [{ email }] : [])] });
    if (collision) throw new ApiError({ code: "ACCOUNT_EXISTS", message: "An account already uses that phone number or email.", status: 409 });
    const recovery = email ? undefined : issueRecoveryCode();
    const account = await AccountModel.create({
      fullName: input.fullName,
      phoneNumber: input.phoneNumber,
      ...(email ? { email } : {}),
      ...(recovery ? { recoveryCodeHash: recovery.hash } : {}),
      passwordHash: await argon2.hash(input.password, { type: argon2.argon2id }),
    });
    const response = NextResponse.json({ success: true, message: "Account created successfully", data: {
      user: { id: account.id, fullName: account.fullName, phoneNumber: account.phoneNumber, email: account.email },
      ...(recovery ? { recoveryCode: recovery.code } : {}),
    } }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
    await createSession(account.id, 0, response);
    return response;
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === 11000) return errorResponse(new ApiError({ code: "ACCOUNT_EXISTS", message: "An account already uses that phone number or email.", status: 409 }));
    return errorResponse(error);
  }
}
