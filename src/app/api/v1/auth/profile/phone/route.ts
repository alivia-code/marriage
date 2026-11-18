import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, enforceAuthRateLimit, getAuthenticatedAccount } from "@/server/auth/session";
import { connectToDatabase } from "@/server/db/mongodb";
import { AccountModel } from "@/server/db/models/account";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";

const schema = z.object({ phoneNumber: z.string().trim().regex(/^\+[1-9]\d{7,14}$/) });

export async function PATCH(request: NextRequest) {
  try {
    assertSameOrigin(request);
    await connectToDatabase();
    const account = await getAuthenticatedAccount(request);
    if (account.phoneNumber) throw new ApiError({ code: "PHONE_ALREADY_SET", message: "A phone number is already set for this account.", status: 409 });
    const { phoneNumber } = schema.parse(await readJson(request));
    await enforceAuthRateLimit(request, "register", phoneNumber, 5);
    const updated = await AccountModel.findOneAndUpdate({ _id: account._id, phoneNumber: { $in: [null, ""] }, accountStatus: "ACTIVE" }, { $set: { phoneNumber } }, { new: true, runValidators: true }).select("fullName phoneNumber email").lean();
    if (!updated) throw new ApiError({ code: "PHONE_ALREADY_SET", message: "A phone number is already set for this account.", status: 409 });
    return NextResponse.json({ success: true, message: "Phone number saved", data: { user: { id: updated._id.toString(), fullName: updated.fullName, phoneNumber: updated.phoneNumber, email: updated.email ?? null } } });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === 11000) return errorResponse(new ApiError({ code: "PHONE_ALREADY_IN_USE", message: "This phone number is already linked to another account.", status: 409 }));
    return errorResponse(error);
  }
}
