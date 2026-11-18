import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { readPrivateImage } from "@/integrations/r2/client";
import { GalleryUploadModel } from "@/server/db/models/gallery-upload";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { requireWeddingAdmin } from "@/modules/website/services/website-access";

export async function GET(request: NextRequest, { params }: { params: Promise<{ weddingId: string; uploadId: string }> }) {
  try {
    const { weddingId, uploadId } = await params;
    await requireWeddingAdmin(request, weddingId);
    if (!Types.ObjectId.isValid(uploadId)) throw new ApiError({ code: "NOT_FOUND", message: "Photo not found.", status: 404 });
    const photo = await GalleryUploadModel.findOne({ _id: uploadId, weddingId }).select("+objectKey contentType").lean();
    if (!photo) throw new ApiError({ code: "NOT_FOUND", message: "Photo not found.", status: 404 });
    const image = await readPrivateImage(photo.objectKey);
    const body = new ArrayBuffer(image.body.byteLength);
    new Uint8Array(body).set(image.body);
    return new NextResponse(body, { headers: { "Content-Type": photo.contentType, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (error) { return errorResponse(error); }
}
