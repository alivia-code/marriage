import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { readPrivateImage } from "@/integrations/r2/client";
import { getPublishedWeddingBySlug } from "@/modules/website/services/publication";
import { GallerySettingsModel } from "@/server/db/models/gallery-settings";
import { GalleryUploadModel } from "@/server/db/models/gallery-upload";
import { WeddingModel } from "@/server/db/models/wedding";
import { ApiError, errorResponse } from "@/server/errors/api-error";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ slug: string; uploadId: string }> }) {
  try {
    const { slug, uploadId } = await params;
    if (!Types.ObjectId.isValid(uploadId)) throw new ApiError({ code: "NOT_FOUND", message: "Photo not found.", status: 404 });
    const { publication } = await getPublishedWeddingBySlug(slug);
    const source = `/api/v1/public/weddings/${slug}/gallery/${uploadId}`;
    if (!publication.content.gallery.some((photo) => photo.src === source)) throw new ApiError({ code: "NOT_FOUND", message: "Photo not found.", status: 404 });
    const wedding = await WeddingModel.findOne({ slug, status: "ACTIVE", websiteVisibility: "PUBLIC" }).select("_id").lean();
    if (!wedding || !(await GallerySettingsModel.exists({ weddingId: wedding._id, publicWebsiteEnabled: true }))) throw new ApiError({ code: "NOT_FOUND", message: "Photo not found.", status: 404 });
    const photo = await GalleryUploadModel.findOne({ _id: uploadId, weddingId: wedding._id, approvalStatus: "APPROVED" }).select("+objectKey contentType").lean();
    if (!photo) throw new ApiError({ code: "NOT_FOUND", message: "Photo not found.", status: 404 });
    const image = await readPrivateImage(photo.objectKey);
    const body = new ArrayBuffer(image.body.byteLength);
    new Uint8Array(body).set(image.body);
    return new NextResponse(body, { headers: { "Content-Type": photo.contentType, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...(image.etag ? { ETag: image.etag } : {}) } });
  } catch (error) { return errorResponse(error); }
}
