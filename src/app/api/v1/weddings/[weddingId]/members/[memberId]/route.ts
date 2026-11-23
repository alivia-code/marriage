import { Types } from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { removeMember } from "@/modules/members/service";
import { requireWeddingAdmin } from "@/modules/website/services/website-access";
import { assertSameOrigin } from "@/server/auth/session";
import { ApiError, errorResponse } from "@/server/errors/api-error";

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ weddingId: string; memberId: string }> }) {
  try {
    assertSameOrigin(request);
    const { weddingId, memberId } = await params;
    const access = await requireWeddingAdmin(request, weddingId);
    if (!Types.ObjectId.isValid(memberId)) throw new ApiError({ code: "MEMBER_NOT_FOUND", message: "Member not found.", status: 404 });
    const result = await removeMember(access.weddingId, access.accountId, memberId);
    return NextResponse.json({ success: true, message: "Member removed.", data: result });
  } catch (error) { return errorResponse(error); }
}
