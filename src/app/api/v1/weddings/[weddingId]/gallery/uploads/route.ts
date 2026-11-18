import { NextRequest, NextResponse } from "next/server";
import { requireWeddingAdmin } from "@/modules/website/services/website-access";
import { GalleryUploadModel } from "@/server/db/models/gallery-upload";
import { errorResponse } from "@/server/errors/api-error";

export async function GET(request: NextRequest, { params }: { params: Promise<{ weddingId: string }> }) {
  try {
    const { weddingId } = await params;
    await requireWeddingAdmin(request, weddingId);
    const status = request.nextUrl.searchParams.get("status");
    const filter = status && ["PENDING", "APPROVED", "REJECTED"].includes(status) ? { weddingId, approvalStatus: status } : { weddingId };
    const uploads = await GalleryUploadModel.find(filter).sort({ createdAt: -1 }).select("eventId contentType sizeBytes title alt caption approvalStatus reviewedAt createdAt").lean();
    return NextResponse.json({ success: true, message: "Gallery uploads loaded", data: { uploads: uploads.map((upload) => ({ id: upload._id.toString(), eventId: upload.eventId, contentType: upload.contentType, sizeBytes: upload.sizeBytes, title: upload.title, alt: upload.alt, caption: upload.caption, approvalStatus: upload.approvalStatus, reviewedAt: upload.reviewedAt, createdAt: upload.createdAt })) } });
  } catch (error) { return errorResponse(error); }
}
