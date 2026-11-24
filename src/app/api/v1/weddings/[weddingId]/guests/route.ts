import { NextRequest, NextResponse } from "next/server";
import mongoose, { Types } from "mongoose";
import { z } from "zod";
import { weddingSideSchema } from "@/modules/guests/domain/wedding-side";
import { allowedHeadcountSchema, defaultHeadcount } from "@/modules/guests/domain/headcount";
import { replaceEventAssignments } from "@/modules/guests/services/event-assignments";
import { assertSameOrigin } from "@/server/auth/session";
import { FamilyGroupModel } from "@/server/db/models/family-group";
import { GuestModel } from "@/server/db/models/guest";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { WeddingEventModel } from "@/server/db/models/wedding-event";
import { readJson } from "@/server/http/read-json";
import { requireWeddingPlanner } from "@/modules/website/services/website-access";

type RouteProps = { params: Promise<{ weddingId: string }> };
const guestSchema = z.object({
  side: weddingSideSchema.nullable().optional(),
  fullName: z.string().trim().min(1).max(120),
  allowedHeadcount: allowedHeadcountSchema.default(defaultHeadcount),
  eventIds: z.array(z.string().trim().min(1).max(64)).max(30).default([]),
  phoneNumber: z.union([z.string().trim().regex(/^\+[1-9]\d{7,14}$/), z.literal("")]).optional(),
  email: z.union([z.string().trim().email().max(254), z.literal("")]).optional(),
  familyGroupId: z.string().regex(/^[a-f\d]{24}$/i).optional().or(z.literal("")),
  notes: z.string().trim().max(1000).optional(),
});

export async function GET(request: NextRequest, { params }: RouteProps) {
  try {
    const { weddingId } = await params;
    await requireWeddingPlanner(request, weddingId);
    const guests = await GuestModel.find({ weddingId, status: "ACTIVE" }).sort({ fullName: 1 }).select("fullName allowedHeadcount phoneNumber email familyGroupId notes side createdAt").lean();
    return NextResponse.json({ success: true, message: "Guests loaded", data: { guests } });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: NextRequest, { params }: RouteProps) {
  try {
    assertSameOrigin(request);
    const { weddingId } = await params;
    const { account } = await requireWeddingPlanner(request, weddingId);
    const input = guestSchema.parse(await readJson(request));
    const familyGroupId = input.familyGroupId ? new Types.ObjectId(input.familyGroupId) : undefined;
    if (familyGroupId && !(await FamilyGroupModel.exists({ _id: familyGroupId, weddingId }))) {
      return NextResponse.json({ success: false, message: "Family group not found.", code: "FAMILY_NOT_FOUND" }, { status: 404 });
    }
    const values = { weddingId, side: input.side, fullName: input.fullName, allowedHeadcount: input.allowedHeadcount,
      phoneNumber: input.phoneNumber || undefined, email: input.email || undefined, familyGroupId, notes: input.notes ?? "" };
    let guest;
    if (input.eventIds.length) {
      const session = await mongoose.startSession();
      try {
        guest = await session.withTransaction(async () => {
          const events = await WeddingEventModel.find({ weddingId, isPublished: true }).select("eventKey").session(session).lean();
          const publishedIds = new Set(events.map((event) => event.eventKey));
          if (new Set(input.eventIds).size !== input.eventIds.length || input.eventIds.some((id) => !publishedIds.has(id))) {
            throw new ApiError({ code: "INVALID_EVENTS", message: "Choose published wedding events from the list.", status: 422 });
          }
          const [created] = await GuestModel.create([values], { session });
          await replaceEventAssignments({
            weddingId, subjectType: "GUEST", subjectId: created._id, eventIds: [...publishedIds],
            selectedIds: input.eventIds, assignedBy: account._id, session,
          });
          return created;
        });
      } finally { await session.endSession(); }
    } else {
      guest = await GuestModel.create(values);
    }
    return NextResponse.json({ success: true, message: "Guest added", data: { guest: { id: guest.id, fullName: guest.fullName, allowedHeadcount: guest.allowedHeadcount, phoneNumber: guest.phoneNumber, email: guest.email, familyGroupId: guest.familyGroupId?.toString() } } }, { status: 201 });
  } catch (error) { return errorResponse(error); }
}
