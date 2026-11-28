import sharp from "sharp";
import { ApiError } from "@/server/errors/api-error";
import { maxPhotoUpload, maxStoredPhoto } from "../personalization";

const acceptedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const acceptedFormats = new Set(["jpeg", "png", "webp"]);

function tooLarge() {
  return new ApiError({ code: "PHOTO_TOO_LARGE", message: "Choose a photo no larger than 3 MB.", status: 413 });
}

function unsupportedPhoto() {
  return new ApiError({ code: "INVALID_PHOTO", message: "Choose a valid JPEG, PNG or WebP photo.", status: 415 });
}

export async function prepareWeddingPhoto(request: Request) {
  if (!acceptedTypes.has(request.headers.get("content-type") ?? "") || !request.body) throw unsupportedPhoto();
  if (Number(request.headers.get("content-length")) > maxPhotoUpload) throw tooLarge();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxPhotoUpload) {
        await reader.cancel();
        throw tooLarge();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  try {
    const source = sharp(Buffer.concat(chunks, size), { limitInputPixels: 24_000_000, failOn: "warning" });
    const metadata = await source.metadata();
    if (!metadata.format || !acceptedFormats.has(metadata.format) || (metadata.pages ?? 1) > 1) throw unsupportedPhoto();
    for (const width of [1600, 1100, 750, 500]) {
      const photo = await source.clone().autoOrient().resize(width, width, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 78 }).toBuffer();
      if (photo.length <= maxStoredPhoto) return photo.toString("base64");
    }
  } catch {
    throw unsupportedPhoto();
  }
  throw new ApiError({ code: "PHOTO_TOO_DETAILED", message: "Choose a smaller version of this photo.", status: 422 });
}
