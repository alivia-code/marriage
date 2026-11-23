import { NextRequest, NextResponse } from "next/server";
import { assertSameOrigin } from "@/server/auth/session";
import { WeddingEventModel } from "@/server/db/models/wedding-event";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";
import { requireWeddingPlanner } from "@/modules/website/services/website-access";
import { websiteEventSchema } from "@/modules/website/website-content";

type RouteProps = { params: Promise<{ weddingId: string; eventKey: string }> };
const patchSchema = websiteEventSchema.omit({ id: true }).partial();

export async function PATCH(request: NextRequest, { params }: RouteProps) {
  try {
    assertSameOrigin(request);
    const { weddingId, eventKey } = await params;
    await requireWeddingPlanner(request, weddingId);
    const patch = patchSchema.parse(await readJson(request));
    const event = await WeddingEventModel.findOneAndUpdate(
      { weddingId, eventKey, isIncludedInDraft: true },
      { $set: Object.fromEntries(Object.entries(patch).map(([key, value]) => [`draftData.${key}`, value])) },
      { new: true, runValidators: true },
    ).lean();
    if (!event) throw new ApiError({ code: "NOT_FOUND", message: "Event not found.", status: 404 });
    return NextResponse.json({ success: true, message: "Event updated", data: { event: event.draftData } });
  } catch (error) { return errorResponse(error); }
}

export async function DELETE(request: NextRequest, { params }: RouteProps) {
  try {
    assertSameOrigin(request);
    const { weddingId, eventKey } = await params;
    await requireWeddingPlanner(request, weddingId);
    const event = await WeddingEventModel.findOneAndUpdate(
      { weddingId, eventKey, isIncludedInDraft: true },
      { $set: { isIncludedInDraft: false } },
      { new: true },
    ).lean();
    if (!event) throw new ApiError({ code: "NOT_FOUND", message: "Event not found.", status: 404 });
    return NextResponse.json({ success: true, message: "Event removed from the draft", data: {} });
  } catch (error) { return errorResponse(error); }
}
