import { Types } from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { revokeMemberInvitation } from "@/modules/members/service";
import { assertSameOrigin } from "@/server/auth/session";
import { requireWeddingAdmin } from "@/modules/website/services/website-access";
import { ApiError, errorResponse } from "@/server/errors/api-error";

export async function POST(request: NextRequest, { params }: { params: Promise<{ weddingId: string; invitationId: string }> }) {
  try {
    assertSameOrigin(request);
    const { weddingId, invitationId } = await params;
    const access = await requireWeddingAdmin(request, weddingId);
    if (!Types.ObjectId.isValid(invitationId)) throw new ApiError({ code: "NOT_FOUND", message: "Invitation not found.", status: 404 });
    await revokeMemberInvitation(access.weddingId, access.accountId, invitationId);
    return NextResponse.json({ success: true, message: "Invitation revoked.", data: { status: "REVOKED" } });
  } catch (error) { return errorResponse(error); }
}
