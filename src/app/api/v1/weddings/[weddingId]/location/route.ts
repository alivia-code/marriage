import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin } from "@/server/auth/session";
import { requireWeddingAdmin } from "@/modules/website/services/website-access";
import { WeddingModel } from "@/server/db/models/wedding";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";

const locationSchema = z.object({
  venue: z.string().trim().min(1, "Enter the main wedding venue.").max(200),
  city: z.string().trim().min(1, "Enter the wedding city.").max(100),
  state: z.string().trim().max(100),
  country: z.string().trim().max(100),
  latitude: z.number().min(-90).max(90).optional().nullable(),
  longitude: z.number().min(-180).max(180).optional().nullable(),
});

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ weddingId: string }> }) {
  try {
    assertSameOrigin(request);
    const { weddingId } = await params;
    await requireWeddingAdmin(request, weddingId);
    const location = locationSchema.parse(await readJson(request));
    const wedding = await WeddingModel.findOneAndUpdate({ _id: weddingId, status: "ACTIVE" }, { $set: { location } }, { new: true, runValidators: true }).select("location").lean();
    if (!wedding) throw new ApiError({ code: "NOT_FOUND", message: "Wedding not found.", status: 404 });
    return NextResponse.json({ success: true, message: "Wedding location updated", data: { location: wedding.location } });
  } catch (error) { return errorResponse(error); }
}
