import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { assertSameOrigin } from "@/server/auth/session";
import { WeddingEventModel } from "@/server/db/models/wedding-event";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";
import { requireWeddingAdmin } from "@/modules/website/services/website-access";
import { websiteEventSchema } from "@/modules/website/website-content";

type RouteProps = { params: Promise<{ weddingId: string }> };
const createEventSchema = websiteEventSchema.omit({ id: true });

export async function GET(request: NextRequest, { params }: RouteProps) {
  try {
    const { weddingId } = await params;
    await requireWeddingAdmin(request, weddingId);
    const publishedOnly = request.nextUrl.searchParams.get("status") === "PUBLISHED";
    const events = await WeddingEventModel.find(publishedOnly ? { weddingId, isPublished: true } : { weddingId, isIncludedInDraft: true })
      .sort(publishedOnly ? { "publishedData.date": 1, "publishedData.startTime": 1 } : { "draftData.date": 1, "draftData.startTime": 1 }).lean();
    return NextResponse.json({ success: true, message: "Events loaded", data: { events: events.map((event) => publishedOnly ? event.publishedData : event.draftData).filter(Boolean) } });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: NextRequest, { params }: RouteProps) {
  try {
    assertSameOrigin(request);
    const { weddingId } = await params;
    await requireWeddingAdmin(request, weddingId);
    const data = createEventSchema.parse(await readJson(request));
    const event = { ...data, id: randomUUID() };
    await WeddingEventModel.create({ weddingId, eventKey: event.id, draftData: event, isIncludedInDraft: true, isPublished: false });
    return NextResponse.json({ success: true, message: "Event created", data: { event } }, { status: 201 });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === 11000) return errorResponse(new ApiError({ code: "EVENT_EXISTS", message: "An event with that identifier already exists.", status: 409 }));
    return errorResponse(error);
  }
}
