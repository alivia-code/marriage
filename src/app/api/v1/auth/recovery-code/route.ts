import argon2 from "argon2";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { issueRecoveryCode, phoneOnlyAccount } from "@/modules/auth/services/recovery-code";
import { assertSameOrigin, enforceAuthRateLimit, getAuthenticatedAccount } from "@/server/auth/session";
import { AccountModel } from "@/server/db/models/account";
import { connectToDatabase } from "@/server/db/mongodb";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";

const schema = z.object({ password: z.string().min(1).max(128) });

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const { password } = schema.parse(await readJson(request));
    await connectToDatabase();
    const account = await getAuthenticatedAccount(request);
    const filter = { ...phoneOnlyAccount, _id: account._id, phoneNumber: account.phoneNumber };
    if (!account.phoneNumber || account.email) throw new ApiError({
      code: "RECOVERY_CODE_UNAVAILABLE", message: "Recovery codes are available for phone-only accounts.", status: 403,
    });
    await enforceAuthRateLimit(request, "recovery-code-generate", account._id.toString(), 5, "identifier");
    const current = await AccountModel.findOne(filter).select("+passwordHash +recoveryCodeHash").lean();
    if (!current?.passwordHash || !await argon2.verify(current.passwordHash, password).catch(() => false)) {
      throw new ApiError({ code: "INVALID_CREDENTIALS", message: "Enter your current password.", status: 401 });
    }
    const recovery = issueRecoveryCode();
    const result = await AccountModel.updateOne(
      { ...filter, passwordHash: current.passwordHash, recoveryCodeHash: current.recoveryCodeHash ?? null },
      { $set: { recoveryCodeHash: recovery.hash } },
    );
    if (!result.matchedCount) throw new ApiError({
      code: "RECOVERY_CODE_CHANGED", message: "Your account changed. Sign in again before generating a recovery code.", status: 409,
    });
    return NextResponse.json({ success: true, data: { recoveryCode: recovery.code } }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) { return errorResponse(error); }
}
