import { Types } from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { assertSameOrigin } from "@/server/auth/session";
import { requireWeddingAdmin } from "@/modules/website/services/website-access";
import { GuestInvitationModel } from "@/server/db/models/guest-invitation";
import { ApiError, errorResponse } from "@/server/errors/api-error";

export async function POST(request: NextRequest, { params }: { params: Promise<{ weddingId: string; invitationId: string }> }) {
  try {
    assertSameOrigin(request);
    const { weddingId, invitationId } = await params;
    await requireWeddingAdmin(request, weddingId);
    if (!Types.ObjectId.isValid(invitationId)) throw new ApiError({ code: "NOT_FOUND", message: "Invitation not found.", status: 404 });
    const invitation = await GuestInvitationModel.findOneAndUpdate({ _id: invitationId, weddingId, status: "PENDING_APPROVAL" }, { $set: { status: "REJECTED" } }, { new: true }).select("_id status").lean();
    if (!invitation) throw new ApiError({ code: "NOT_FOUND", message: "Pending invitation not found.", status: 404 });
    return NextResponse.json({ success: true, message: "Invitation rejected", data: { status: invitation.status } });
  } catch (error) { return errorResponse(error); }
}
