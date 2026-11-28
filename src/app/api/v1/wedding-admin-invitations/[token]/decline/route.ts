import { NextRequest, NextResponse } from "next/server";
import { declineMemberInvitation } from "@/modules/members/service";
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
    await enforceAuthRateLimit(request, "admin-invite", "decline:" + account._id, 5);
    await declineMemberInvitation(token, account.email, account._id);
    return NextResponse.json({ success: true, message: "Invitation declined.", data: { status: "DECLINED" } });
  } catch (error) { return errorResponse(error); }
}
