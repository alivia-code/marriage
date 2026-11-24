import argon2 from "argon2";
import { createHash } from "node:crypto";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, createSession, enforceAuthRateLimit } from "@/server/auth/session";
import { connectToDatabase } from "@/server/db/mongodb";
import { AccountModel } from "@/server/db/models/account";
import { PasswordResetTokenModel } from "@/server/db/models/password-reset-token";
import { SessionModel } from "@/server/db/models/session";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";
import { workspaceInvitationReturnPath } from "@/modules/auth/workspace-invitation-return";

const schema = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/), password: z.string().min(12).max(128), confirmPassword: z.string(), returnTo: z.string().max(100).optional() }).refine((value) => value.password === value.confirmPassword, { path: ["confirmPassword"], message: "Passwords must match." });
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    await connectToDatabase();
    const input = schema.parse(await readJson(request));
    await enforceAuthRateLimit(request, "password-reset", input.token, 5);
    const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
    const session = await mongoose.startSession();
    let accountId: mongoose.Types.ObjectId | undefined;
    try {
      await session.withTransaction(async () => {
        const resetToken = await PasswordResetTokenModel.findOneAndUpdate({ tokenHash: hashToken(input.token), usedAt: null, expiresAt: { $gt: new Date() } }, { $set: { usedAt: new Date() } }, { new: true, session });
        if (!resetToken) throw new ApiError({ code: "RESET_LINK_INVALID", message: "This password reset link is invalid, expired, or already used.", status: 400 });
        const address = resetToken.email;
        const account = await AccountModel.findOneAndUpdate(
          { _id: resetToken.accountId, accountStatus: "ACTIVE", ...(address ? { email: address } : {}) },
          { $set: { passwordHash, ...(address ? { emailVerifiedFor: address } : {}) } },
          { new: true, session },
        ).select("_id").lean();
        if (!account) throw new ApiError({ code: "ACCOUNT_UNAVAILABLE", message: "This account is unavailable.", status: 400 });
        accountId = account._id;
        await PasswordResetTokenModel.updateMany({ accountId: account._id, usedAt: null }, { $set: { usedAt: new Date() } }, { session });
        await SessionModel.deleteMany({ accountId: account._id }, { session });
      });
    } finally { await session.endSession(); }
    if (!accountId) throw new ApiError({ code: "PASSWORD_RESET_FAILED", message: "Password could not be reset.", status: 500 });
    const returnTo = workspaceInvitationReturnPath(input.returnTo);
    const response = NextResponse.json({ success: true, message: "Password reset successfully", data: { returnTo } });
    await createSession(accountId.toString(), response);
    return response;
  } catch (error) { return errorResponse(error); }
}
