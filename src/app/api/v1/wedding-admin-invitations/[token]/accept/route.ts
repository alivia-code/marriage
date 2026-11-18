import { createHash } from "node:crypto";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAccount, assertSameOrigin, enforceAuthRateLimit } from "@/server/auth/session";
import { connectToDatabase } from "@/server/db/mongodb";
import { WeddingAdminInvitationModel } from "@/server/db/models/wedding-admin-invitation";
import { WeddingMemberModel } from "@/server/db/models/wedding-member";
import { WeddingModel } from "@/server/db/models/wedding";
import { ApiError, errorResponse } from "@/server/errors/api-error";

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function POST(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  try {
    assertSameOrigin(request);
    await connectToDatabase();
    const { token } = await params;
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw new ApiError({ code: "INVITATION_NOT_FOUND", message: "Partner invitation not found or expired.", status: 404 });
    const account = await getAuthenticatedAccount(request);
    if (!account.email) throw new ApiError({ code: "EMAIL_REQUIRED", message: "Sign in with the email address that received this partner invitation.", status: 403 });
    if (!account.phoneNumber) throw new ApiError({ code: "PROFILE_INCOMPLETE", message: "Add a mobile number to your account before accepting partner access.", status: 409 });
    await enforceAuthRateLimit(request, "admin-invite", account.email, 5);
    const invitation = await WeddingAdminInvitationModel.findOne({ tokenHash: hashToken(token), invitedEmail: account.email.toLowerCase(), status: "PENDING", expiresAt: { $gt: new Date() } }).select("weddingId invitedEmail").lean();
    if (!invitation) throw new ApiError({ code: "INVITATION_NOT_FOUND", message: "Partner invitation not found, expired, or addressed to another email.", status: 404 });
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const current = await WeddingAdminInvitationModel.findOneAndUpdate({ _id: invitation._id, weddingId: invitation.weddingId, status: "PENDING", expiresAt: { $gt: new Date() } }, { $set: { status: "ACCEPTED", acceptedBy: account._id, acceptedAt: new Date() } }, { new: true, session });
        if (!current) throw new ApiError({ code: "INVITATION_ALREADY_USED", message: "This partner invitation has already been used.", status: 409 });
        const wedding = await WeddingModel.findOne({ _id: invitation.weddingId, status: "ACTIVE" }).session(session).select("_id").lean();
        if (!wedding) throw new ApiError({ code: "WEDDING_NOT_ACTIVE", message: "This wedding is no longer accepting members.", status: 409 });
        await WeddingMemberModel.create([{ weddingId: invitation.weddingId, accountId: account._id, role: "ADMIN", membershipStatus: "ACTIVE" }], { session });
      });
    } finally { await session.endSession(); }
    return NextResponse.json({ success: true, message: "Partner invitation accepted. You now have equal Admin access.", data: { weddingId: invitation.weddingId.toString() } });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === 11000) return errorResponse(new ApiError({ code: "ACCOUNT_ALREADY_IN_WEDDING", message: "This account already has an active wedding membership.", status: 409 }));
    return errorResponse(error);
  }
}
