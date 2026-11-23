import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { assertSameOrigin } from "@/server/auth/session";
import { WeddingEventModel } from "@/server/db/models/wedding-event";
import { WebsiteDraftModel } from "@/server/db/models/website-draft";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";
import { requireWeddingPlanner } from "@/modules/website/services/website-access";
import { MAX_WEBSITE_EVENTS, websiteEventSchema } from "@/modules/website/website-content";

type RouteProps = { params: Promise<{ weddingId: string }> };
const createEventSchema = websiteEventSchema.omit({ id: true });

export async function GET(request: NextRequest, { params }: RouteProps) {
  try {
    const { weddingId } = await params;
    await requireWeddingPlanner(request, weddingId);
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
    await requireWeddingPlanner(request, weddingId);
    const data = createEventSchema.parse(await readJson(request));
    const event = { ...data, id: randomUUID() };
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        // Serialize additions with other inserts and full website draft saves for this wedding.
        const draft = await WebsiteDraftModel.updateOne({ weddingId }, { $inc: { __v: 1 } }, { session });
        if (!draft.matchedCount) throw new ApiError({ code: "DRAFT_NOT_FOUND", message: "Website draft was not found.", status: 404 });
        const count = await WeddingEventModel.countDocuments({ weddingId, isIncludedInDraft: true }).session(session);
        if (count >= MAX_WEBSITE_EVENTS) {
          throw new ApiError({ code: "EVENT_LIMIT", message: `The celebration schedule can hold up to ${MAX_WEBSITE_EVENTS} events.`, status: 409 });
        }
        await WeddingEventModel.create([{ weddingId, eventKey: event.id, draftData: event, isIncludedInDraft: true, isPublished: false }], { session });
      });
    } finally {
      await session.endSession();
    }
    return NextResponse.json({ success: true, message: "Event created", data: { event } }, { status: 201 });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === 11000) return errorResponse(new ApiError({ code: "EVENT_EXISTS", message: "An event with that identifier already exists.", status: 409 }));
    return errorResponse(error);
  }
}
