import { NextRequest, NextResponse } from "next/server";
import { resolveGalleryAccess } from "@/modules/gallery/services/access";
import { GalleryUploadModel } from "@/server/db/models/gallery-upload";
import { errorResponse } from "@/server/errors/api-error";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    const { link } = await resolveGalleryAccess(token, "view");
    const photos = await GalleryUploadModel.find({ weddingId: link.weddingId, approvalStatus: "APPROVED", ...(link.eventId ? { eventId: link.eventId } : {}) }).sort({ createdAt: -1 }).select("eventId title alt caption contentType createdAt").lean();
    return NextResponse.json({ success: true, message: "Approved gallery photos loaded", data: { photos: photos.map((photo) => ({ id: photo._id.toString(), eventId: photo.eventId, title: photo.title, alt: photo.alt, caption: photo.caption, contentType: photo.contentType, createdAt: photo.createdAt })) } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return errorResponse(error); }
}
