import { createHash, randomBytes } from "node:crypto";
import { connectToDatabase } from "@/server/db/mongodb";
import { GalleryAccessLinkModel } from "@/server/db/models/gallery-access-link";
import { GallerySettingsModel } from "@/server/db/models/gallery-settings";
import { ApiError } from "@/server/errors/api-error";

export const createGalleryToken = () => randomBytes(32).toString("base64url");
const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

export async function resolveGalleryAccess(token: string, operation: "upload" | "view" | "landing") {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw new ApiError({ code: "GALLERY_LINK_NOT_FOUND", message: "Gallery link not found.", status: 404 });
  await connectToDatabase();
  const link = await GalleryAccessLinkModel.findOne({ tokenHash: tokenHash(token), expiresAt: { $gt: new Date() }, revokedAt: null }).lean();
  if (!link) throw new ApiError({ code: "GALLERY_LINK_NOT_FOUND", message: "Gallery link not found.", status: 404 });
  const settings = await GallerySettingsModel.findOne({ weddingId: link.weddingId }).lean();
  if (!settings?.enabled || (operation === "upload" && (!settings.uploadsAllowed || !link.canUpload)) || (operation === "view" && !link.canViewApproved) || (operation === "landing" && !link.canUpload && !link.canViewApproved)) {
    throw new ApiError({ code: "GALLERY_ACCESS_DENIED", message: "This gallery link does not allow that operation.", status: 403 });
  }
  return { link, settings };
}

export function hashGalleryToken(token: string) {
  return tokenHash(token);
}
