import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { resolveGalleryAccess } from "@/modules/gallery/services/access";
import { readPrivateImage } from "@/integrations/r2/client";
import { GalleryUploadModel } from "@/server/db/models/gallery-upload";
import { ApiError, errorResponse } from "@/server/errors/api-error";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ token: string; uploadId: string }> }) {
  try {
    const { token, uploadId } = await params;
    if (!Types.ObjectId.isValid(uploadId)) throw new ApiError({ code: "NOT_FOUND", message: "Photo not found.", status: 404 });
    const { link } = await resolveGalleryAccess(token, "view");
    const photo = await GalleryUploadModel.findOne({ _id: uploadId, weddingId: link.weddingId, approvalStatus: "APPROVED", ...(link.eventId ? { eventId: link.eventId } : {}) }).select("+objectKey contentType").lean();
    if (!photo) throw new ApiError({ code: "NOT_FOUND", message: "Photo not found.", status: 404 });
    const image = await readPrivateImage(photo.objectKey);
    const body = new ArrayBuffer(image.body.byteLength);
    new Uint8Array(body).set(image.body);
    return new NextResponse(body, { headers: { "Content-Type": photo.contentType, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", ...(image.etag ? { ETag: image.etag } : {}) } });
  } catch (error) { return errorResponse(error); }
}
