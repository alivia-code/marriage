import { NextRequest, NextResponse } from "next/server";
import { assertSameOrigin } from "@/server/auth/session";
import { WeddingModel } from "@/server/db/models/wedding";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { requireWeddingAdmin } from "@/modules/website/services/website-access";

export async function POST(request: NextRequest, { params }: { params: Promise<{ weddingId: string }> }) {
  try {
    assertSameOrigin(request);
    const { weddingId } = await params;
    await requireWeddingAdmin(request, weddingId);
    const wedding = await WeddingModel.findOneAndUpdate(
      { _id: weddingId, status: "ACTIVE" },
      { $set: { websiteVisibility: "HIDDEN" } },
      { new: true },
    ).select("slug websiteVisibility").lean();
    if (!wedding) throw new ApiError({ code: "NOT_FOUND", message: "Wedding not found.", status: 404 });
    return NextResponse.json({ success: true, message: "Wedding website hidden", data: { websiteVisibility: wedding.websiteVisibility } });
  } catch (error) {
    return errorResponse(error);
  }
}
