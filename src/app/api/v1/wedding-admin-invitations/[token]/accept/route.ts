import { NextRequest, NextResponse } from "next/server";
import { acceptMemberInvitation } from "@/modules/members/service";
import { getAuthenticatedAccount, assertSameOrigin, enforceAuthRateLimit } from "@/server/auth/session";
import { connectToDatabase } from "@/server/db/mongodb";
import { ApiError, errorResponse } from "@/server/errors/api-error";

export async function POST(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  try {
    assertSameOrigin(request);
    await connectToDatabase();
    const { token } = await params;
    const account = await getAuthenticatedAccount(request);
    if (!account.email) throw new ApiError({ code: "EMAIL_REQUIRED", message: "Sign in with the email address that received this invitation.", status: 403 });
    if (account.emailVerifiedFor !== account.email) throw new ApiError({ code: "EMAIL_NOT_VERIFIED", message: "Verify your email using a password reset link before responding to the invitation.", status: 403 });
    if (!account.phoneNumber) throw new ApiError({ code: "PROFILE_INCOMPLETE", message: "Add a mobile number to your account before accepting.", status: 409 });
    await enforceAuthRateLimit(request, "admin-invite", "accept:" + account._id, 5);
    const data = await acceptMemberInvitation(token, account.email, account._id);
    return NextResponse.json({ success: true, message: "Invitation accepted.", data });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === 11000) {
      return errorResponse(new ApiError({ code: "ACCOUNT_ALREADY_IN_WEDDING", message: "This account already belongs to an active wedding.", status: 409 }));
    }
    return errorResponse(error);
  }
}
