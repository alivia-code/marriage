import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { assertSameOrigin } from "@/server/auth/session";
import { GuestInvitationModel } from "@/server/db/models/guest-invitation";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { requireWeddingAdmin } from "@/modules/website/services/website-access";

export async function POST(request: NextRequest, { params }: { params: Promise<{ weddingId: string; invitationId: string }> }) {
  try {
    assertSameOrigin(request);
    const { weddingId, invitationId } = await params;
    await requireWeddingAdmin(request, weddingId);
    if (!Types.ObjectId.isValid(invitationId)) throw new ApiError({ code: "NOT_FOUND", message: "Invitation not found.", status: 404 });
    const invitation = await GuestInvitationModel.findOneAndUpdate(
      { _id: invitationId, weddingId, status: { $in: ["APPROVED", "SENT"] } },
      { $set: { status: "REVOKED", revokedAt: new Date() }, $unset: { tokenHash: "", expiresAt: "" } },
      { new: true },
    ).select("_id").lean();
    if (!invitation) throw new ApiError({ code: "NOT_FOUND", message: "Active invitation not found.", status: 404 });
    return NextResponse.json({ success: true, message: "Invitation access revoked", data: {} });
  } catch (error) { return errorResponse(error); }
}
