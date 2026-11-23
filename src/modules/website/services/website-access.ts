import { Types } from "mongoose";
import type { NextRequest } from "next/server";
import { connectToDatabase } from "@/server/db/mongodb";
import { getAuthenticatedAccount } from "@/server/auth/session";
import { WeddingMemberModel } from "@/server/db/models/wedding-member";
import { ApiError } from "@/server/errors/api-error";

export async function requireWeddingAdmin(request: NextRequest, weddingId: string) {
  await connectToDatabase();
  const account = await getAuthenticatedAccount(request);
  const access = await requireWeddingAdminForAccount(account._id, weddingId);
  return { ...access, account };
}

export async function requireWeddingPlanner(request: NextRequest, weddingId: string) {
  await connectToDatabase();
  const account = await getAuthenticatedAccount(request);
  if (!Types.ObjectId.isValid(weddingId)) throw new ApiError({ code: "NOT_FOUND", message: "Wedding not found.", status: 404 });
  const id = new Types.ObjectId(weddingId);
  const member = await WeddingMemberModel.findOne({
    weddingId: id, accountId: account._id, membershipStatus: "ACTIVE", role: { $in: ["ADMIN", "MANAGER"] },
  }).select("role").lean();
  if (!member) throw new ApiError({ code: "NOT_FOUND", message: "Wedding not found.", status: 404 });
  return { account, weddingId: id, role: member.role };
}

export async function requireWeddingAdminForAccount(accountId: Types.ObjectId, weddingId: string) {
  if (!Types.ObjectId.isValid(weddingId)) throw new ApiError({ code: "NOT_FOUND", message: "Wedding not found.", status: 404 });
  const member = await WeddingMemberModel.findOne({
    weddingId: new Types.ObjectId(weddingId), accountId, membershipStatus: "ACTIVE", role: "ADMIN",
  }).lean();
  if (!member) throw new ApiError({ code: "NOT_FOUND", message: "Wedding not found.", status: 404 });
  return { accountId, weddingId: new Types.ObjectId(weddingId) };
}
