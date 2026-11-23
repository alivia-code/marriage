import { createHash, randomBytes } from "node:crypto";
import mongoose, { type ClientSession, type Types } from "mongoose";
import { AccountModel } from "@/server/db/models/account";
import { WeddingAdminInvitationModel } from "@/server/db/models/wedding-admin-invitation";
import { WeddingMemberModel } from "@/server/db/models/wedding-member";
import { WeddingModel } from "@/server/db/models/wedding";
import { ApiError } from "@/server/errors/api-error";
import type { MemberRole } from "./roles";

const validToken = /^[A-Za-z0-9_-]{43}$/;
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const missingInvitation = () => new ApiError({ code: "INVITATION_NOT_FOUND", message: "This invitation is no longer available or is addressed to another email.", status: 404 });
const activeAccount = () => new ApiError({ code: "ACCOUNT_ALREADY_IN_WEDDING", message: "That account already belongs to an active wedding.", status: 409 });

async function withMembershipWrite<T>(weddingId: Types.ObjectId, operation: (session: ClientSession) => Promise<T>, adminId?: Types.ObjectId) {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(async () => {
      // All membership mutations write the same wedding before checking roles or counting Admins.
      const wedding = await WeddingModel.updateOne({ _id: weddingId, status: "ACTIVE" }, { $inc: { __v: 1 } }, { session, timestamps: false });
      if (!wedding.matchedCount || (adminId && !await WeddingMemberModel.exists({ weddingId, accountId: adminId, membershipStatus: "ACTIVE", role: "ADMIN" }).session(session))) {
        throw new ApiError({ code: "NOT_FOUND", message: "Wedding not found.", status: 404 });
      }
      return operation(session);
    });
  } finally { await session.endSession(); }
}

export async function listMembers(weddingId: Types.ObjectId, accountId: Types.ObjectId) {
  const memberships = await WeddingMemberModel.find({ weddingId, membershipStatus: "ACTIVE" }).sort({ createdAt: 1 }).select("role accountId").lean();
  const accounts = await AccountModel.find({ _id: { $in: memberships.map((member) => member.accountId) } }).select("fullName email").lean();
  const contacts = new Map(accounts.map((account) => [account._id.toString(), account]));
  return memberships.map((member) => {
    const memberAccount = contacts.get(member.accountId.toString());
    return { id: member._id.toString(), role: member.role, name: memberAccount?.fullName ?? "Unavailable account", email: memberAccount?.email ?? null, isCurrentUser: member.accountId.equals(accountId) };
  });
}

export async function listMemberInvitations(weddingId: Types.ObjectId) {
  const invitations = await WeddingAdminInvitationModel.find({ weddingId }).sort({ createdAt: -1 }).select("invitedEmail role status expiresAt createdAt acceptedAt").lean();
  const now = new Date();
  return invitations.map((invitation) => ({
    ...invitation,
    role: invitation.role ?? "ADMIN",
    status: invitation.status === "PENDING" && invitation.expiresAt <= now ? "EXPIRED" as const : invitation.status,
  }));
}

export async function createMemberInvitation(weddingId: Types.ObjectId, adminId: Types.ObjectId, email: string, role: MemberRole) {
  const token = randomBytes(32).toString("base64url");
  return withMembershipWrite(weddingId, async (session) => {
    const target = await AccountModel.findOne({ email, accountStatus: "ACTIVE" }).select("_id").session(session).lean();
    if (target && await WeddingMemberModel.exists({ accountId: target._id, membershipStatus: "ACTIVE" }).session(session)) throw activeAccount();
    if (await WeddingAdminInvitationModel.exists({ weddingId, invitedEmail: email, status: "PENDING", expiresAt: { $gt: new Date() } }).session(session)) {
      throw new ApiError({ code: "INVITATION_PENDING", message: "There is already a pending invitation for this email. Revoke it before creating a new link.", status: 409 });
    }
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const [invitation] = await WeddingAdminInvitationModel.create([{
      weddingId, invitedEmail: email, role, tokenHash: hashToken(token), expiresAt, invitedBy: adminId, status: "PENDING",
    }], { session });
    return { invitationId: invitation.id, token, expiresAt };
  }, adminId);
}

export async function revokeMemberInvitation(weddingId: Types.ObjectId, adminId: Types.ObjectId, invitationId: string) {
  await withMembershipWrite(weddingId, async (session) => {
    const result = await WeddingAdminInvitationModel.updateOne(
      { _id: invitationId, weddingId, status: "PENDING", expiresAt: { $gt: new Date() } },
      { $set: { status: "REVOKED" } }, { session },
    );
    if (!result.matchedCount) throw missingInvitation();
  }, adminId);
}

export async function findMemberInvitation(token: string) {
  if (!validToken.test(token)) return null;
  return WeddingAdminInvitationModel.findOne({ tokenHash: hashToken(token), status: "PENDING", expiresAt: { $gt: new Date() } })
    .select("weddingId invitedEmail role").lean();
}

async function requireRecipientInvitation(token: string, email: string) {
  const invitation = await findMemberInvitation(token);
  if (!invitation || invitation.invitedEmail !== email.toLowerCase()) throw missingInvitation();
  return invitation;
}

export async function acceptMemberInvitation(token: string, email: string, accountId: Types.ObjectId) {
  const invitation = await requireRecipientInvitation(token, email);
  const { weddingId } = invitation;
  return withMembershipWrite(weddingId, async (session) => {
    const current = await WeddingAdminInvitationModel.findOneAndUpdate(
      { _id: invitation._id, weddingId, invitedEmail: email.toLowerCase(), status: "PENDING", expiresAt: { $gt: new Date() } },
      { $set: { status: "ACCEPTED", acceptedBy: accountId, acceptedAt: new Date() } }, { new: true, session },
    );
    if (!current) throw missingInvitation();
    if (await WeddingMemberModel.exists({ accountId, membershipStatus: "ACTIVE" }).session(session)) throw activeAccount();
    const role = current.role ?? "ADMIN";
    await WeddingMemberModel.updateOne({ weddingId, accountId }, { $set: { role, membershipStatus: "ACTIVE" } }, { upsert: true, runValidators: true, session });
    return { weddingId: weddingId.toString(), role };
  });
}

export async function declineMemberInvitation(token: string, email: string, accountId: Types.ObjectId) {
  const invitation = await requireRecipientInvitation(token, email);
  await withMembershipWrite(invitation.weddingId, async (session) => {
    const now = new Date();
    const result = await WeddingAdminInvitationModel.updateOne(
      { _id: invitation._id, weddingId: invitation.weddingId, invitedEmail: invitation.invitedEmail, status: "PENDING", expiresAt: { $gt: now } },
      { $set: { status: "DECLINED", declinedBy: accountId, declinedAt: now } }, { session, runValidators: true },
    );
    if (!result.matchedCount) throw missingInvitation();
  });
}

export async function removeMember(weddingId: Types.ObjectId, adminId: Types.ObjectId, memberId: string) {
  return withMembershipWrite(weddingId, async (session) => {
    const member = await WeddingMemberModel.findOne({ _id: memberId, weddingId, membershipStatus: "ACTIVE" }).session(session);
    if (!member) throw new ApiError({ code: "MEMBER_NOT_FOUND", message: "Active member not found.", status: 404 });
    if (member.role === "ADMIN" && await WeddingMemberModel.countDocuments({ weddingId, role: "ADMIN", membershipStatus: "ACTIVE" }).session(session) <= 1) {
      throw new ApiError({ code: "LAST_ADMIN", message: "The last Admin cannot be removed. Add another Admin first.", status: 409 });
    }
    member.membershipStatus = "REMOVED";
    await member.save({ session });
    return { removedCurrentUser: member.accountId.equals(adminId) };
  }, adminId);
}
