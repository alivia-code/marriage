import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin } from "@/server/auth/session";
import { requireWeddingPlanner } from "@/modules/website/services/website-access";
import { FamilyGroupModel } from "@/server/db/models/family-group";
import { GuestEventAssignmentModel } from "@/server/db/models/guest-event-assignment";
import { GuestModel } from "@/server/db/models/guest";
import { WeddingEventModel } from "@/server/db/models/wedding-event";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";
import { resolveEligibleEventIds, type EventEligibilityAssignment } from "@/modules/guests/domain/event-eligibility";
import { getEligibleEventsForGuests } from "@/modules/guests/services/event-assignments";

type RouteProps = { params: Promise<{ weddingId: string }> };
const subjectSchema = z.object({ subjectType: z.enum(["GUEST", "FAMILY"]), subjectId: z.string().regex(/^[a-f\d]{24}$/i) });
const updateSchema = subjectSchema.extend({ eventIds: z.array(z.string().trim().min(1).max(64)).max(30), inheritFamily: z.boolean().optional() });

async function validateSubject(weddingId: string, subjectType: "GUEST" | "FAMILY", subjectId: string) {
  if (subjectType === "GUEST") {
    const guest = await GuestModel.findOne({ _id: subjectId, weddingId, status: "ACTIVE" }).select("_id familyGroupId").lean();
    if (!guest) throw new ApiError({ code: "SUBJECT_NOT_FOUND", message: "Active guest not found.", status: 404 });
    return { id: guest._id, familyGroupId: guest.familyGroupId ?? null };
  }

  const family = await FamilyGroupModel.findOne({ _id: subjectId, weddingId }).select("_id").lean();
  if (!family) throw new ApiError({ code: "SUBJECT_NOT_FOUND", message: "Family group not found.", status: 404 });
  return { id: family._id, familyGroupId: null };
}

export async function GET(request: NextRequest, { params }: RouteProps) {
  try {
    const { weddingId } = await params;
    await requireWeddingPlanner(request, weddingId);
    const subject = subjectSchema.parse(Object.fromEntries(request.nextUrl.searchParams.entries()));
    const subjectRecord = await validateSubject(weddingId, subject.subjectType, subject.subjectId);
    const familyGroupId = subjectRecord.familyGroupId?.toString();
    const assignmentScopes = [
      { subjectType: subject.subjectType, subjectId: subjectRecord.id },
      ...(subject.subjectType === "GUEST" && familyGroupId ? [{ subjectType: "FAMILY", subjectId: subjectRecord.familyGroupId! }] : []),
    ];
    const [events, assignments] = await Promise.all([
      WeddingEventModel.find({ weddingId, isPublished: true }).select("eventKey publishedData").sort({ "publishedData.date": 1 }).lean(),
      GuestEventAssignmentModel.find({ weddingId, $or: assignmentScopes }).select("subjectType subjectId eventId isEligible").lean(),
    ]);
    const eligibilityAssignments: EventEligibilityAssignment[] = assignments.map((assignment) => ({
      subjectType: assignment.subjectType,
      subjectId: assignment.subjectId.toString(),
      eventId: assignment.eventId,
      isEligible: assignment.isEligible,
    }));
    const eventIds = events.map((event) => event.eventKey);
    const assignedEventIds = [...resolveEligibleEventIds(eventIds, {
      subjectType: subject.subjectType,
      subjectId: subjectRecord.id.toString(),
      ...(subject.subjectType === "GUEST" ? { familyGroupId } : {}),
    }, eligibilityAssignments)];
    const hasIndividualAssignments = subject.subjectType === "GUEST" && assignments.some((assignment) => assignment.subjectType === "GUEST");
    return NextResponse.json({ success: true, message: "Event assignments loaded", data: {
      assignedEventIds,
      familyEventIds: familyGroupId ? [...resolveEligibleEventIds(eventIds, { subjectType: "FAMILY", subjectId: familyGroupId }, eligibilityAssignments)] : [],
      inheritsFamily: subject.subjectType === "GUEST" && Boolean(familyGroupId) && !hasIndividualAssignments,
      events: events.map((event) => ({ id: event.eventKey, title: event.publishedData?.title ?? "Wedding event", date: event.publishedData?.date ?? "" })),
    } });
  } catch (error) { return errorResponse(error); }
}

export async function PUT(request: NextRequest, { params }: RouteProps) {
  try {
    assertSameOrigin(request);
    const { weddingId } = await params;
    const { account } = await requireWeddingPlanner(request, weddingId);
    const input = updateSchema.parse(await readJson(request));
    if (new Set(input.eventIds).size !== input.eventIds.length) throw new ApiError({ code: "DUPLICATE_EVENTS", message: "Each event may only be selected once.", status: 422 });
    if (input.inheritFamily && input.subjectType !== "GUEST") throw new ApiError({ code: "INVALID_INHERITANCE", message: "Only an individual guest can inherit family event defaults.", status: 422 });
    const subject = await validateSubject(weddingId, input.subjectType, input.subjectId);
    if (input.inheritFamily && !subject.familyGroupId) throw new ApiError({ code: "FAMILY_REQUIRED", message: "Add this guest to a family group before using family defaults.", status: 422 });
    const events = await WeddingEventModel.find({ weddingId, isPublished: true }).select("eventKey").lean();
    const publishedIds = new Set(events.map((event) => event.eventKey));
    if (input.eventIds.some((eventId) => !publishedIds.has(eventId))) throw new ApiError({ code: "INVALID_EVENTS", message: "Assignments can include only currently published events.", status: 422 });
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        await GuestEventAssignmentModel.deleteMany({ weddingId, subjectType: input.subjectType, subjectId: subject.id }, { session });
        if (!input.inheritFamily) {
          const selected = new Set(input.eventIds);
          await GuestEventAssignmentModel.insertMany(events.map((event) => ({
            weddingId, subjectType: input.subjectType, subjectId: subject.id, eventId: event.eventKey,
            isEligible: selected.has(event.eventKey), assignedBy: account._id,
          })), { session });
        }
      });
    } finally { await session.endSession(); }
    const assignedEventIds = input.inheritFamily
      ? [...((await getEligibleEventsForGuests(weddingId, [subject.id])).get(input.subjectId) ?? [])]
      : input.eventIds;
    return NextResponse.json({ success: true, message: input.inheritFamily ? "Guest will use family event defaults." : "Event assignments saved.", data: { assignedEventIds, inheritsFamily: Boolean(input.inheritFamily) } });
  } catch (error) { return errorResponse(error); }
}
