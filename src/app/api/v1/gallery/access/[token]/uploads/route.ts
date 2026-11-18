import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { resolveGalleryAccess } from "@/modules/gallery/services/access";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { GalleryUploadModel } from "@/server/db/models/gallery-upload";
import { WeddingEventModel } from "@/server/db/models/wedding-event";
import { storePrivateImage, deletePrivateImage } from "@/integrations/r2/client";
import { assertSameOrigin, enforceAuthRateLimit } from "@/server/auth/session";
import { hashGalleryToken } from "@/modules/gallery/services/access";

export const runtime = "nodejs";
const MAX_BYTES = 10 * 1024 * 1024;
const metadataSchema = z.object({ title: z.string().trim().max(160).optional(), alt: z.string().trim().max(300).optional(), caption: z.string().trim().max(500).optional(), eventId: z.string().trim().max(64).optional() });

function verifyImageSignature(type: string, bytes: Uint8Array) {
  if (type === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === "image/png") return bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value);
  if (type === "image/webp") return bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  return false;
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  try {
    assertSameOrigin(request);
    const rawLength = request.headers.get("content-length");
    if (!rawLength || !/^\d+$/.test(rawLength)) throw new ApiError({ code: "CONTENT_LENGTH_REQUIRED", message: "Upload size could not be verified. Please retry the upload.", status: 411 });
    const length = Number(rawLength);
    if (length > MAX_BYTES + 32 * 1024) throw new ApiError({ code: "FILE_TOO_LARGE", message: "Choose an image smaller than 10 MB.", status: 413 });
    const { token } = await params;
    const { link, settings } = await resolveGalleryAccess(token, "upload");
    await enforceAuthRateLimit(request, "gallery-upload", hashGalleryToken(token), 20);
    if (!settings.requireApproval) throw new ApiError({ code: "GALLERY_POLICY_INVALID", message: "Gallery uploads must be reviewed before they can be displayed.", status: 409 });
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new ApiError({ code: "FILE_REQUIRED", message: "Choose an image to upload.", status: 422 });
    if (file.size < 1 || file.size > MAX_BYTES) throw new ApiError({ code: "FILE_TOO_LARGE", message: "Choose an image smaller than 10 MB.", status: 413 });
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new ApiError({ code: "UNSUPPORTED_FILE_TYPE", message: "Use a JPEG, PNG or WebP image.", status: 415 });
    const metadata = metadataSchema.parse({ title: form.get("title") ?? "", alt: form.get("alt") ?? "", caption: form.get("caption") ?? "", eventId: form.get("eventId") ?? "" });
    const eventId = link.eventId ?? metadata.eventId;
    if (link.eventId && metadata.eventId && metadata.eventId !== link.eventId) throw new ApiError({ code: "EVENT_LINK_MISMATCH", message: "This upload link is restricted to its selected event.", status: 403 });
    if (eventId && !(await WeddingEventModel.exists({ weddingId: link.weddingId, eventKey: eventId, isPublished: true }))) throw new ApiError({ code: "EVENT_NOT_FOUND", message: "Event album not found.", status: 404 });
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!verifyImageSignature(file.type, bytes)) throw new ApiError({ code: "INVALID_IMAGE", message: "The selected file does not match a supported image type.", status: 415 });
    const uploadId = randomUUID();
    const key = `${link.weddingId.toString()}/gallery/${eventId ?? "general"}/${uploadId}`;
    await storePrivateImage({ key, body: bytes, contentType: file.type });
    try {
      await GalleryUploadModel.create({ weddingId: link.weddingId, ...(eventId ? { eventId } : {}), accessLinkId: link._id, objectKey: key, contentType: file.type, sizeBytes: bytes.byteLength, title: metadata.title ?? "", alt: metadata.alt ?? "", caption: metadata.caption ?? "", approvalStatus: "PENDING" });
    } catch (error) {
      await deletePrivateImage(key).catch(() => undefined);
      throw error;
    }
    return NextResponse.json({ success: true, message: "Photo uploaded and sent for Admin review", data: { uploadId, approvalStatus: "PENDING" } }, { status: 201 });
  } catch (error) { return errorResponse(error); }
}
