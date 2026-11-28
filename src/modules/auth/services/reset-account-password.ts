import argon2 from "argon2";
import mongoose from "mongoose";
import { AccountModel } from "@/server/db/models/account";
import { PasswordResetTokenModel } from "@/server/db/models/password-reset-token";
import { SessionModel } from "@/server/db/models/session";
import { ApiError } from "@/server/errors/api-error";
import { hashRecoveryCode, issueRecoveryCode, phoneOnlyAccount } from "./recovery-code";

type ResetProof = { tokenHash: string } | { phoneNumber: string; recoveryCode: string };

function invalidRecoveryCode() {
  return new ApiError({ code: "RECOVERY_CODE_INVALID", message: "The phone number or recovery code is invalid or the code has already been used.", status: 400 });
}

export async function resetAccountPassword(proof: ResetProof, password: string) {
  const phoneProof = "phoneNumber" in proof
    ? { ...phoneOnlyAccount, phoneNumber: proof.phoneNumber, recoveryCodeHash: hashRecoveryCode(proof.recoveryCode) }
    : null;
  // Only do expensive password hashing for valid high-entropy phone recovery codes.
  if (phoneProof && !await AccountModel.exists(phoneProof)) throw invalidRecoveryCode();
  const replacement = phoneProof ? issueRecoveryCode() : undefined;
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(async () => {
      let accountId: mongoose.Types.ObjectId;
      let authVersion: number;
      if (phoneProof && replacement) {
        const account = await AccountModel.findOneAndUpdate(
          phoneProof, { $set: { passwordHash, recoveryCodeHash: replacement.hash }, $inc: { authVersion: 1 } }, { new: true, session },
        ).select("_id authVersion").lean();
        if (!account) throw invalidRecoveryCode();
        accountId = account._id;
        authVersion = account.authVersion!;
      } else if ("tokenHash" in proof) {
        const resetToken = await PasswordResetTokenModel.findOneAndUpdate(
          { tokenHash: proof.tokenHash, usedAt: null, expiresAt: { $gt: new Date() } },
          { $set: { usedAt: new Date() } }, { new: true, session },
        );
        if (!resetToken?.email) throw new ApiError({ code: "RESET_LINK_INVALID", message: "This password reset link is invalid, expired, or already used.", status: 400 });
        const address = resetToken.email;
        const account = await AccountModel.findOneAndUpdate(
          { _id: resetToken.accountId, accountStatus: "ACTIVE", email: address },
          { $set: { passwordHash, emailVerifiedFor: address, passwordEmailVerifiedFor: address }, $inc: { authVersion: 1 } },
          { new: false, session },
        ).select("_id authVersion +passwordEmailVerifiedFor +emailVerifiedFor +passwordHash +googleSubject").lean();
        if (!account) throw new ApiError({ code: "ACCOUNT_UNAVAILABLE", message: "This account is unavailable.", status: 400 });
        accountId = account._id;
        authVersion = (account.authVersion ?? 0) + 1;
        const verifiedGoogleOnly = !account.passwordHash && account.emailVerifiedFor === address;
        // A link without evidence of mailbox ownership has to be confirmed again by its owner.
        if (account.googleSubject && account.passwordEmailVerifiedFor !== address && !verifiedGoogleOnly) {
          await AccountModel.updateOne({ _id: accountId }, { $unset: { googleSubject: "" } }, { session });
        }
      } else throw invalidRecoveryCode();

      await PasswordResetTokenModel.updateMany({ accountId, usedAt: null }, { $set: { usedAt: new Date() } }, { session });
      await SessionModel.deleteMany({ accountId }, { session });
      return { accountId, authVersion, recoveryCode: replacement?.code };
    });
  } finally {
    await session.endSession();
  }
}
