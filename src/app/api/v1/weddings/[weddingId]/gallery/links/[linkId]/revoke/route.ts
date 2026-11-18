import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { assertSameOrigin } from "@/server/auth/session";
import { GalleryAccessLinkModel } from "@/server/db/models/gallery-access-link";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { requireWeddingAdmin } from "@/modules/website/services/website-access";

export async function POST(request: NextRequest, { params }: { params: Promise<{ weddingId: string; linkId: string }> }) {
  try {
    assertSameOrigin(request);
    const { weddingId, linkId } = await params;
    await requireWeddingAdmin(request, weddingId);
    if (!Types.ObjectId.isValid(linkId)) throw new ApiError({ code: "NOT_FOUND", message: "Gallery link not found.", status: 404 });
    const link = await GalleryAccessLinkModel.findOneAndUpdate({ _id: linkId, weddingId, revokedAt: null }, { $set: { revokedAt: new Date(), tokenHash: `revoked:${linkId}` } }, { new: true });
    if (!link) throw new ApiError({ code: "NOT_FOUND", message: "Active gallery link not found.", status: 404 });
    return NextResponse.json({ success: true, message: "Gallery link revoked", data: { revokedAt: link.revokedAt } });
  } catch (error) { return errorResponse(error); }
}
