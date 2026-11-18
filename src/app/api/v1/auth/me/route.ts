import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/server/db/mongodb";
import { getAuthenticatedAccount } from "@/server/auth/session";
import { errorResponse } from "@/server/errors/api-error";

export async function GET(request: NextRequest) {
  try {
    await connectToDatabase();
    const account = await getAuthenticatedAccount(request);
    return NextResponse.json({ success: true, message: "Account loaded", data: { user: { id: account._id.toString(), fullName: account.fullName, phoneNumber: account.phoneNumber, email: account.email ?? null } } });
  } catch (error) {
    return errorResponse(error);
  }
}
