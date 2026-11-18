import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { assertSameOrigin } from "@/server/auth/session";
import { deletePrivateImage } from "@/integrations/r2/client";
import { GalleryUploadModel } from "@/server/db/models/gallery-upload";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";
import { requireWeddingAdmin } from "@/modules/website/services/website-access";

const reviewSchema = z.object({ decision: z.enum(["APPROVED", "REJECTED"]), title: z.string().trim().max(160).optional(), alt: z.string().trim().max(300).optional(), caption: z.string().trim().max(500).optional() });

export async function POST(request: NextRequest, { params }: { params: Promise<{ weddingId: string; uploadId: string }> }) {
  try {
    assertSameOrigin(request);
    const { weddingId, uploadId } = await params;
    const { account } = await requireWeddingAdmin(request, weddingId);
    if (!Types.ObjectId.isValid(uploadId)) throw new ApiError({ code: "NOT_FOUND", message: "Photo not found.", status: 404 });
    const input = reviewSchema.parse(await readJson(request));
    const upload = await GalleryUploadModel.findOne({ _id: uploadId, weddingId, approvalStatus: "PENDING" }).select("+objectKey");
    if (!upload) throw new ApiError({ code: "NOT_FOUND", message: "Pending photo not found.", status: 404 });
    if (input.decision === "REJECTED") await deletePrivateImage(upload.objectKey);
    upload.approvalStatus = input.decision;
    upload.reviewedBy = account._id;
    upload.reviewedAt = new Date();
    if (input.title !== undefined) upload.title = input.title;
    if (input.alt !== undefined) upload.alt = input.alt;
    if (input.caption !== undefined) upload.caption = input.caption;
    await upload.save();
    return NextResponse.json({ success: true, message: input.decision === "APPROVED" ? "Photo approved for private gallery viewing" : "Photo rejected and removed from private storage", data: { approvalStatus: upload.approvalStatus } });
  } catch (error) { return errorResponse(error); }
}
