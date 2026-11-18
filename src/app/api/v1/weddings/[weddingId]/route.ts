import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin } from "@/server/auth/session";
import { requireWeddingAdmin } from "@/modules/website/services/website-access";
import { WeddingModel } from "@/server/db/models/wedding";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";

const patchSchema = z.object({
  weddingTitle: z.string().trim().min(1).max(160).optional(),
  weddingDate: z.iso.date().nullable().optional(),
}).refine((value) => Object.keys(value).length > 0, "Provide wedding title or date to update.");

export async function GET(request: NextRequest, { params }: { params: Promise<{ weddingId: string }> }) {
  try {
    const { weddingId } = await params;
    await requireWeddingAdmin(request, weddingId);
    const wedding = await WeddingModel.findOne({ _id: weddingId, status: "ACTIVE" }).select("weddingTitle slug weddingDate location websiteVisibility").lean();
    if (!wedding) throw new ApiError({ code: "NOT_FOUND", message: "Wedding not found.", status: 404 });
    return NextResponse.json({ success: true, message: "Wedding loaded", data: { wedding: { ...wedding, id: wedding._id.toString(), _id: undefined, weddingDate: wedding.weddingDate?.toISOString().slice(0, 10) ?? null } } });
  } catch (error) { return errorResponse(error); }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ weddingId: string }> }) {
  try {
    assertSameOrigin(request);
    const { weddingId } = await params;
    await requireWeddingAdmin(request, weddingId);
    const input = patchSchema.parse(await readJson(request));
    const set: Record<string, unknown> = {};
    if (input.weddingTitle !== undefined) set.weddingTitle = input.weddingTitle;
    if (input.weddingDate !== undefined) set.weddingDate = input.weddingDate ? new Date(input.weddingDate + "T00:00:00Z") : null;
    const wedding = await WeddingModel.findOneAndUpdate({ _id: weddingId, status: "ACTIVE" }, { $set: set }, { new: true, runValidators: true }).select("weddingTitle slug weddingDate location websiteVisibility").lean();
    if (!wedding) throw new ApiError({ code: "NOT_FOUND", message: "Wedding not found.", status: 404 });
    return NextResponse.json({ success: true, message: "Wedding details updated", data: { wedding: { id: wedding._id.toString(), weddingTitle: wedding.weddingTitle, slug: wedding.slug, weddingDate: wedding.weddingDate?.toISOString().slice(0, 10) ?? null, location: wedding.location, websiteVisibility: wedding.websiteVisibility } } });
  } catch (error) { return errorResponse(error); }
}
