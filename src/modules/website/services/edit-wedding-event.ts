import type { Types } from "mongoose";
import type { z } from "zod";
import { ApiError } from "@/server/errors/api-error";
import { WeddingEventModel } from "@/server/db/models/wedding-event";
import { eventTimeOrderMessage, type editEventSchema } from "../website-content";

type EventPatch = z.infer<typeof editEventSchema>;

export async function editWeddingEvent(weddingId: Types.ObjectId, eventKey: string, patch: EventPatch) {
  const scope = { weddingId, eventKey, isIncludedInDraft: true };
  const invalidTimes = () => new ApiError({ code: "INVALID_EVENT_TIMES", message: eventTimeOrderMessage, status: 422 });
  const { startTime, endTime } = patch;
  if (startTime && endTime && endTime <= startTime) throw invalidTimes();

  // Validate an unchanged time against the value at the moment of the write.
  const timeConstraint = startTime && endTime === undefined
    ? { $or: [{ "draftData.endTime": { $in: [null, ""] } }, { "draftData.endTime": { $gt: startTime } }] }
    : endTime && startTime === undefined ? { "draftData.startTime": { $lt: endTime } } : {};
  const event = await WeddingEventModel.findOneAndUpdate(
    { ...scope, ...timeConstraint },
    { $set: Object.fromEntries(Object.entries(patch).map(([key, value]) => [`draftData.${key}`, value])) },
    { new: true, runValidators: true },
  ).lean();
  if (event) return event.draftData;
  if (await WeddingEventModel.exists(scope)) throw invalidTimes();
  throw new ApiError({ code: "NOT_FOUND", message: "Event not found.", status: 404 });
}
