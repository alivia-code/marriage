import { Types } from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { assertSameOrigin } from "@/server/auth/session";
import { requireWeddingAdmin } from "@/modules/website/services/website-access";
import { WeddingAdminInvitationModel } from "@/server/db/models/wedding-admin-invitation";
import { ApiError, errorResponse } from "@/server/errors/api-error";

export async function POST(request: NextRequest, { params }: { params: Promise<{ weddingId: string; invitationId: string }> }) {
  try {
    assertSameOrigin(request);
    const { weddingId, invitationId } = await params;
    await requireWeddingAdmin(request, weddingId);
    if (!Types.ObjectId.isValid(invitationId)) throw new ApiError({ code: "NOT_FOUND", message: "Partner invitation not found.", status: 404 });
    const invitation = await WeddingAdminInvitationModel.findOneAndUpdate({ _id: invitationId, weddingId, status: "PENDING" }, { $set: { status: "REVOKED" } }, { new: true }).select("status").lean();
    if (!invitation) throw new ApiError({ code: "NOT_FOUND", message: "Pending partner invitation not found.", status: 404 });
    return NextResponse.json({ success: true, message: "Partner invitation revoked", data: { status: invitation.status } });
  } catch (error) { return errorResponse(error); }
}
