import { Types, type ClientSession } from "mongoose";
import { GuestEventAssignmentModel } from "@/server/db/models/guest-event-assignment";
import { GuestModel } from "@/server/db/models/guest";
import { WeddingEventModel } from "@/server/db/models/wedding-event";
import { resolveEligibleEventIds, type EventEligibilityAssignment } from "@/modules/guests/domain/event-eligibility";

export async function replaceEventAssignments({
  weddingId, subjectType, subjectId, eventIds, selectedIds, assignedBy, session,
}: {
  weddingId: Types.ObjectId | string; subjectType: "GUEST" | "FAMILY"; subjectId: Types.ObjectId;
  eventIds: string[]; selectedIds: string[]; assignedBy: Types.ObjectId; session: ClientSession;
}) {
  await GuestEventAssignmentModel.deleteMany({ weddingId, subjectType, subjectId }, { session });
  if (!eventIds.length) return;
  const selected = new Set(selectedIds);
  await GuestEventAssignmentModel.insertMany(eventIds.map((eventId) => ({
    weddingId, subjectType, subjectId, eventId, isEligible: selected.has(eventId), assignedBy,
  })), { session });
}

export async function getEligibleEventsForGuests(weddingId: Types.ObjectId | string, guestIds: Types.ObjectId[], session?: ClientSession) {
  if (!guestIds.length) return new Map<string, Set<string>>();
  const guests = await GuestModel.find({ weddingId, _id: { $in: guestIds }, status: "ACTIVE" }).select("_id familyGroupId").session(session ?? null).lean();
  if (!guests.length) return new Map<string, Set<string>>();

  const familyIds = [...new Set(guests.flatMap((guest) => guest.familyGroupId ? [guest.familyGroupId] : []))];
  const assignmentScopes = [
    { subjectType: "GUEST", subjectId: { $in: guests.map((guest) => guest._id) } },
    ...(familyIds.length ? [{ subjectType: "FAMILY", subjectId: { $in: familyIds } }] : []),
  ];
  const events = await WeddingEventModel.find({ weddingId, isPublished: true }).select("eventKey").session(session ?? null).lean();
  const assignments = await GuestEventAssignmentModel.find({ weddingId, $or: assignmentScopes })
    .select("subjectType subjectId eventId isEligible").session(session ?? null).lean();
  const eventIds = events.map((event) => event.eventKey);
  const eligibilityAssignments: EventEligibilityAssignment[] = assignments.map((assignment) => ({
    subjectType: assignment.subjectType,
    subjectId: assignment.subjectId.toString(),
    eventId: assignment.eventId,
    isEligible: assignment.isEligible,
  }));
  const result = new Map<string, Set<string>>();
  for (const guest of guests) {
    const guestKey = guest._id.toString();
    result.set(guestKey, resolveEligibleEventIds(eventIds, {
      subjectType: "GUEST",
      subjectId: guestKey,
      familyGroupId: guest.familyGroupId?.toString(),
    }, eligibilityAssignments));
  }
  return result;
}
