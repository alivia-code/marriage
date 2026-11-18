import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin } from "@/server/auth/session";
import { env } from "@/config/env";
import { GalleryAccessLinkModel } from "@/server/db/models/gallery-access-link";
import { GallerySettingsModel } from "@/server/db/models/gallery-settings";
import { WeddingEventModel } from "@/server/db/models/wedding-event";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";
import { requireWeddingAdmin } from "@/modules/website/services/website-access";

type RouteProps = { params: Promise<{ weddingId: string }> };
const schema = z.object({ eventId: z.string().trim().max(64).optional(), canUpload: z.boolean(), canViewApproved: z.boolean(), expiresAt: z.iso.datetime() });
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function GET(request: NextRequest, { params }: RouteProps) {
  try {
    const { weddingId } = await params;
    await requireWeddingAdmin(request, weddingId);
    const links = await GalleryAccessLinkModel.find({ weddingId }).sort({ createdAt: -1 }).select("eventId canUpload canViewApproved expiresAt revokedAt createdAt").lean();
    return NextResponse.json({ success: true, message: "Gallery links loaded", data: { links } });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: NextRequest, { params }: RouteProps) {
  try {
    assertSameOrigin(request);
    const { weddingId } = await params;
    const { account } = await requireWeddingAdmin(request, weddingId);
    const input = schema.parse(await readJson(request));
    const expiresAt = new Date(input.expiresAt);
    if (expiresAt <= new Date() || expiresAt.getTime() > Date.now() + 365 * 24 * 60 * 60 * 1000) throw new ApiError({ code: "INVALID_EXPIRY", message: "Set an expiry within the next year.", status: 422 });
    const settings = await GallerySettingsModel.findOne({ weddingId }).lean();
    if (!settings?.enabled || (input.canUpload && !settings.uploadsAllowed)) throw new ApiError({ code: "GALLERY_PERMISSION_DISABLED", message: "Enable the gallery and its upload permission before creating this link.", status: 409 });
    if (input.eventId && !(await WeddingEventModel.exists({ weddingId, eventKey: input.eventId, isPublished: true }))) throw new ApiError({ code: "EVENT_NOT_FOUND", message: "Event album not found.", status: 404 });
    const token = randomBytes(32).toString("base64url");
    await GalleryAccessLinkModel.create({ weddingId, tokenHash: hashToken(token), eventId: input.eventId || undefined, canUpload: input.canUpload, canViewApproved: input.canViewApproved, expiresAt, createdBy: account._id });
    const baseUrl = (env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin).replace(/\/$/, "");
    return NextResponse.json({ success: true, message: "Gallery link created", data: { shareUrl: `${baseUrl}/gallery/${token}`, expiresAt } }, { status: 201 });
  } catch (error) { return errorResponse(error); }
}
