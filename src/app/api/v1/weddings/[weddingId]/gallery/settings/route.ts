import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin } from "@/server/auth/session";
import { GallerySettingsModel } from "@/server/db/models/gallery-settings";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";
import { requireWeddingAdmin } from "@/modules/website/services/website-access";

const settingsSchema = z.object({ enabled: z.boolean(), uploadsAllowed: z.boolean(), publicWebsiteEnabled: z.boolean(), requireApproval: z.literal(true) }).refine((value) => value.uploadsAllowed ? value.enabled : true, "Enable the gallery before enabling uploads.");

export async function GET(request: NextRequest, { params }: { params: Promise<{ weddingId: string }> }) {
  try {
    const { weddingId } = await params;
    await requireWeddingAdmin(request, weddingId);
    const settings = await GallerySettingsModel.findOne({ weddingId }).select("enabled uploadsAllowed publicWebsiteEnabled requireApproval").lean();
    if (!settings) throw new ApiError({ code: "GALLERY_NOT_FOUND", message: "Gallery settings not found.", status: 404 });
    return NextResponse.json({ success: true, message: "Gallery settings loaded", data: { settings } });
  } catch (error) { return errorResponse(error); }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ weddingId: string }> }) {
  try {
    assertSameOrigin(request);
    const { weddingId } = await params;
    await requireWeddingAdmin(request, weddingId);
    const input = settingsSchema.parse(await readJson(request));
    const settings = await GallerySettingsModel.findOneAndUpdate({ weddingId }, { $set: input }, { new: true, runValidators: true }).select("enabled uploadsAllowed publicWebsiteEnabled requireApproval").lean();
    if (!settings) throw new ApiError({ code: "GALLERY_NOT_FOUND", message: "Gallery settings not found.", status: 404 });
    return NextResponse.json({ success: true, message: "Gallery settings saved", data: { settings } });
  } catch (error) { return errorResponse(error); }
}
