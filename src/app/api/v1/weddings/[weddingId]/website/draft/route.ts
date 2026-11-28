import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { WebsiteDraftModel } from "@/server/db/models/website-draft";
import { WeddingEventModel } from "@/server/db/models/wedding-event";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { assertSameOrigin } from "@/server/auth/session";
import { requireWeddingAdmin } from "@/modules/website/services/website-access";
import { createEventSchema, eventTimeOrderMessage, websiteContentSchema, websiteDraftUpdateContentSchema, websiteEventSchema, websiteTemplateSchema } from "@/modules/website/website-content";
import { readJson } from "@/server/http/read-json";
import { emptyPersonalization, personalizationFields, readPersonalization } from "@/modules/website/personalization";

const updateSchema = z.object({
  templateId: websiteTemplateSchema,
  content: websiteDraftUpdateContentSchema,
  personalization: personalizationFields.optional(),
});

type RouteProps = { params: Promise<{ weddingId: string }> };
const draftHeaders = { "Cache-Control": "private, no-store" };

export async function GET(request: NextRequest, { params }: RouteProps) {
  try {
    const { weddingId } = await params;
    await requireWeddingAdmin(request, weddingId);
    const draft = await WebsiteDraftModel.findOne({ weddingId }).select("templateId content updatedAt personalization.fields").lean();
    if (!draft) throw new ApiError({ code: "DRAFT_NOT_FOUND", message: "Website draft was not found.", status: 404 });
    const events = await WeddingEventModel.find({ weddingId, isIncludedInDraft: true }).sort({ "draftData.date": 1, "draftData.startTime": 1 }).lean();
    const parsed = websiteContentSchema.parse({ ...draft.content, events: events.map((event) => event.draftData) });
    const personalization = readPersonalization(draft.personalization).fields;
    return NextResponse.json({ success: true, message: "Website draft loaded", data: { draft: { templateId: draft.templateId, content: parsed, personalization, updatedAt: draft.updatedAt } } }, { headers: draftHeaders });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: NextRequest, { params }: RouteProps) {
  try {
    assertSameOrigin(request);
    const { weddingId } = await params;
    const { account } = await requireWeddingAdmin(request, weddingId);
    const input = updateSchema.parse(await readJson(request));
    const { events, ...content } = input.content;
    const mongoSession = await mongoose.startSession();
    let savedAt = new Date();
    let personalization = emptyPersonalization;
    let savedEvents = events;
    try {
      await mongoSession.withTransaction(async () => {
        const draft = await WebsiteDraftModel.findOneAndUpdate(
          { weddingId },
          { $set: { templateId: input.templateId, content, updatedBy: account._id, ...(input.personalization ? { "personalization.fields": input.personalization } : {}) } },
          { new: true, runValidators: true, session: mongoSession },
        ).select("updatedAt personalization.fields").lean();
        if (!draft) throw new ApiError({ code: "DRAFT_NOT_FOUND", message: "Website draft was not found.", status: 404 });
        if (events) {
          const existing = await WeddingEventModel.find({ weddingId, eventKey: { $in: events.map((event) => event.id) } })
            .select("eventKey draftData.startTime draftData.endTime draftData.venue draftData.address").session(mongoSession).lean();
          const byId = new Map(existing.map((event) => [event.eventKey, event.draftData]));
          for (const event of events) {
            const previous = byId.get(event.id);
            if (!previous) createEventSchema.parse(event);
            else if ((previous.venue && !event.venue) || (previous.address && !event.address) || (previous.endTime && !event.endTime)) {
              throw new ApiError({ code: "EVENT_DETAILS_REQUIRED", message: "Keep the recorded venue, address and end time for this event.", status: 422 });
            }
            else if (event.endTime && event.endTime <= event.startTime &&
              (event.startTime !== previous.startTime || event.endTime !== previous.endTime)) {
              throw new ApiError({ code: "INVALID_EVENT_TIMES", message: eventTimeOrderMessage, status: 422 });
            }
          }
          await WeddingEventModel.updateMany({ weddingId, isIncludedInDraft: true }, { $set: { isIncludedInDraft: false } }, { session: mongoSession });
          for (const event of events) {
            await WeddingEventModel.findOneAndUpdate(
              { weddingId, eventKey: event.id },
              { $set: { draftData: event, isIncludedInDraft: true }, $setOnInsert: { weddingId, eventKey: event.id, isPublished: false } },
              { upsert: true, new: true, runValidators: true, session: mongoSession },
            );
          }
        } else {
          const records = await WeddingEventModel.find({ weddingId, isIncludedInDraft: true })
            .sort({ "draftData.date": 1, "draftData.startTime": 1, _id: 1 }).session(mongoSession).lean();
          savedEvents = websiteEventSchema.array().parse(records.map((event) => event.draftData));
        }
        savedAt = draft.updatedAt;
        personalization = readPersonalization(draft.personalization).fields;
      });
    } finally {
      await mongoSession.endSession();
    }
    return NextResponse.json({ success: true, message: "Website draft saved", data: { draft: { templateId: input.templateId, content: { ...content, events: savedEvents }, personalization, updatedAt: savedAt } } }, { headers: draftHeaders });
  } catch (error) {
    return errorResponse(error);
  }
}
