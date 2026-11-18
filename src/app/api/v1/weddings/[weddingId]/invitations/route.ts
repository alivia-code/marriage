import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { assertSameOrigin } from "@/server/auth/session";
import { FamilyGroupModel } from "@/server/db/models/family-group";
import { GuestModel } from "@/server/db/models/guest";
import { GuestInvitationModel } from "@/server/db/models/guest-invitation";
import { WeddingEventModel } from "@/server/db/models/wedding-event";
import { WeddingModel } from "@/server/db/models/wedding";
import { getEligibleEventsForGuests } from "@/modules/guests/services/event-assignments";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";
import { requireWeddingAdmin } from "@/modules/website/services/website-access";

type RouteProps = { params: Promise<{ weddingId: string }> };
const invitationSchema = z.object({
  recipientType: z.enum(["GUEST", "FAMILY"]),
  recipientId: z.string().regex(/^[a-f\d]{24}$/i),
  eventIds: z.array(z.string().trim().min(1).max(64)).min(1).max(30),
});

export async function GET(request: NextRequest, { params }: RouteProps) {
  try {
    const { weddingId } = await params;
    await requireWeddingAdmin(request, weddingId);
    const invitations = await GuestInvitationModel.find({ weddingId }).select("recipientType recipientId guestIds eventIds status expiresAt approvedAt revokedAt createdAt").sort({ createdAt: -1 }).lean();
    return NextResponse.json({ success: true, message: "Invitations loaded", data: { invitations } });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: NextRequest, { params }: RouteProps) {
  try {
    assertSameOrigin(request);
    const { weddingId } = await params;
    await requireWeddingAdmin(request, weddingId);
    if (!(await WeddingModel.exists({ _id: weddingId, status: "ACTIVE", websiteVisibility: "PUBLIC" }))) throw new ApiError({ code: "WEBSITE_NOT_PUBLIC", message: "Publish the wedding website before preparing guest invitations.", status: 409 });
    const input = invitationSchema.parse(await readJson(request));
    if (new Set(input.eventIds).size !== input.eventIds.length) throw new ApiError({ code: "INVALID_EVENTS", message: "An event may only be selected once.", status: 422 });
    const recipientId = new Types.ObjectId(input.recipientId);
    let guestIds: Types.ObjectId[];
    if (input.recipientType === "GUEST") {
      const guest = await GuestModel.findOne({ _id: recipientId, weddingId, status: "ACTIVE" }).select("_id").lean();
      if (!guest) throw new ApiError({ code: "RECIPIENT_NOT_FOUND", message: "Guest not found.", status: 404 });
      guestIds = [guest._id];
    } else {
      const family = await FamilyGroupModel.findOne({ _id: recipientId, weddingId }).select("_id").lean();
      if (!family) throw new ApiError({ code: "RECIPIENT_NOT_FOUND", message: "Family group not found.", status: 404 });
      guestIds = (await GuestModel.find({ weddingId, familyGroupId: family._id, status: "ACTIVE" }).select("_id").lean()).map((guest) => guest._id);
      if (!guestIds.length) throw new ApiError({ code: "RECIPIENT_EMPTY", message: "Family group has no guests.", status: 422 });
    }
    const events = await WeddingEventModel.find({ weddingId, eventKey: { $in: input.eventIds }, isPublished: true }).select("eventKey").lean();
    if (events.length !== input.eventIds.length) throw new ApiError({ code: "INVALID_EVENTS", message: "Choose only events that are already published.", status: 422 });
    const eligibleByGuest = await getEligibleEventsForGuests(weddingId, guestIds);
    const ineligibleGuests = guestIds.filter((guestId) => input.eventIds.some((eventId) => !eligibleByGuest.get(guestId.toString())?.has(eventId)));
    if (ineligibleGuests.length) throw new ApiError({ code: "GUEST_EVENT_ASSIGNMENT_MISMATCH", message: "One or more selected events are not assigned to every guest in this invitation. Update event assignments or split the invitation.", status: 422 });
    const [invitation] = await GuestInvitationModel.create([{
      weddingId,
      recipientType: input.recipientType,
      recipientId,
      guestIds,
      eventIds: input.eventIds,
      status: "PENDING_APPROVAL",
    }]);
    return NextResponse.json({ success: true, message: "Invitation prepared for approval", data: { invitationId: invitation.id, status: invitation.status } }, { status: 201 });
  } catch (error) { return errorResponse(error); }
}
