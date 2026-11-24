import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin } from "@/server/auth/session";
import { GuestInvitationModel } from "@/server/db/models/guest-invitation";
import { WeddingEventModel } from "@/server/db/models/wedding-event";
import { WeddingModel } from "@/server/db/models/wedding";
import { getGuestInvitationEligibility, guestRecipientSchema } from "@/modules/invitations/services/guest-recipients";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";
import { requireWeddingPlanner } from "@/modules/website/services/website-access";

type RouteProps = { params: Promise<{ weddingId: string }> };
const invitationSchema = guestRecipientSchema.extend({
  eventIds: z.array(z.string().trim().min(1).max(64)).min(1).max(30),
});

export async function GET(request: NextRequest, { params }: RouteProps) {
  try {
    const { weddingId } = await params;
    await requireWeddingPlanner(request, weddingId);
    const invitations = await GuestInvitationModel.find({ weddingId }).select("recipientType recipientId guestIds guestAllowances eventIds status expiresAt approvedAt revokedAt createdAt").sort({ createdAt: -1 }).lean();
    return NextResponse.json({ success: true, message: "Invitations loaded", data: { invitations } });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: NextRequest, { params }: RouteProps) {
  try {
    assertSameOrigin(request);
    const { weddingId } = await params;
    await requireWeddingPlanner(request, weddingId);
    if (!(await WeddingModel.exists({ _id: weddingId, status: "ACTIVE", websiteVisibility: "PUBLIC" }))) throw new ApiError({ code: "WEBSITE_NOT_PUBLIC", message: "Publish the wedding website before preparing guest invitations.", status: 409 });
    const input = invitationSchema.parse(await readJson(request));
    if (new Set(input.eventIds).size !== input.eventIds.length) throw new ApiError({ code: "INVALID_EVENTS", message: "An event may only be selected once.", status: 422 });
    const { recipientId, guestIds, guestAllowances, eligibleEventIds } = await getGuestInvitationEligibility(weddingId, input);
    if (!guestIds.length) throw new ApiError({ code: "RECIPIENT_EMPTY", message: "Family group has no guests.", status: 422 });
    const events = await WeddingEventModel.find({ weddingId, eventKey: { $in: input.eventIds }, isPublished: true }).select("eventKey").lean();
    if (events.length !== input.eventIds.length) throw new ApiError({ code: "INVALID_EVENTS", message: "Choose only events that are already published.", status: 422 });
    if (input.eventIds.some((eventId) => !eligibleEventIds.includes(eventId))) throw new ApiError({ code: "GUEST_EVENT_ASSIGNMENT_MISMATCH", message: "One or more selected events are not assigned to every guest in this invitation. Update event assignments or split the invitation.", status: 422 });
    const [invitation] = await GuestInvitationModel.create([{
      weddingId,
      recipientType: input.recipientType,
      recipientId,
      guestIds,
      guestAllowances,
      eventIds: input.eventIds,
      status: "PENDING_APPROVAL",
    }]);
    return NextResponse.json({ success: true, message: "Invitation prepared for approval", data: { invitationId: invitation.id, status: invitation.status } }, { status: 201 });
  } catch (error) { return errorResponse(error); }
}
