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

export async function requireWeddingAdminForAccount(accountId: Types.ObjectId, weddingId: string) {
  if (!Types.ObjectId.isValid(weddingId)) throw new ApiError({ code: "NOT_FOUND", message: "Wedding not found.", status: 404 });
  const member = await WeddingMemberModel.findOne({
    weddingId: new Types.ObjectId(weddingId), accountId, membershipStatus: "ACTIVE", role: "ADMIN",
  }).lean();
  if (!member) throw new ApiError({ code: "NOT_FOUND", message: "Wedding not found.", status: 404 });
  return { accountId, weddingId: new Types.ObjectId(weddingId) };
}
