import { NextRequest, NextResponse } from "next/server";
import { requireWeddingPlanner } from "@/modules/website/services/website-access";
import { GuestInvitationModel } from "@/server/db/models/guest-invitation";
import { GuestModel } from "@/server/db/models/guest";
import { GuestRsvpModel } from "@/server/db/models/guest-rsvp";
import { WeddingEventModel } from "@/server/db/models/wedding-event";
import { errorResponse } from "@/server/errors/api-error";
import { activeHeadcountsByEvent, defaultHeadcount, resolveRsvpHeadcount } from "@/modules/guests/domain/headcount";

export async function GET(request: NextRequest, { params }: { params: Promise<{ weddingId: string }> }) {
  try {
    const { weddingId } = await params;
    await requireWeddingPlanner(request, weddingId);
    const [events, invitations] = await Promise.all([
      WeddingEventModel.find({ weddingId, isPublished: true }).select("eventKey publishedData").lean(),
      GuestInvitationModel.find({ weddingId, status: { $in: ["APPROVED", "SENT"] }, expiresAt: { $gt: new Date() } }).select("guestIds guestAllowances eventIds").lean(),
    ]);
    const invitedByEvent = activeHeadcountsByEvent(invitations);
    const guestIds = new Set(invitations.flatMap((invitation) => invitation.guestIds.map((id) => id.toString())));
    const [responses, guests] = guestIds.size ? await Promise.all([
      GuestRsvpModel.find({ weddingId, guestId: { $in: [...guestIds] } }).select("guestId eventId response headcount respondedAt").lean(),
      GuestModel.find({ weddingId, _id: { $in: [...guestIds] }, status: "ACTIVE" }).select("fullName").lean(),
    ]) : [[], []];
    // An older headcount may outlive the larger invitation that allowed it.
    const currentResponses = responses.filter((item) => {
      const allowance = invitedByEvent.get(item.eventId)?.get(item.guestId.toString());
      return allowance !== undefined && (item.response === "PENDING" ||
        resolveRsvpHeadcount(item.response, item.headcount ?? undefined, allowance) !== null);
    });
    const responseByPair = new Map(currentResponses.map((item) => [`${item.guestId.toString()}:${item.eventId}`, item]));
    const guestNameById = new Map(guests.map((guest) => [guest._id.toString(), guest.fullName]));
    const byEvent = events.map((event) => {
      const invitedGuests = invitedByEvent.get(event.eventKey) ?? new Map<string, number>();
      let accepted = 0; let declined = 0;
      let invitedHeadcount = BigInt(0); let attendingHeadcount = BigInt(0);
      for (const [guestId, allowance] of invitedGuests) {
        invitedHeadcount += BigInt(allowance);
        const reply = responseByPair.get(`${guestId}:${event.eventKey}`);
        if (reply?.response === "ACCEPTED") {
          accepted++;
          attendingHeadcount += BigInt(reply.headcount ?? defaultHeadcount);
        }
        if (reply?.response === "DECLINED") declined++;
      }
      return { eventId: event.eventKey, title: event.publishedData?.title ?? "Wedding event", date: event.publishedData?.date ?? "",
        invited: invitedGuests.size, accepted, declined, pending: invitedGuests.size - accepted - declined,
        invitedHeadcount: invitedHeadcount.toString(), attendingHeadcount: attendingHeadcount.toString() };
    });
    const guestResponses = currentResponses.map((item) => ({
      guestId: item.guestId.toString(), guestName: guestNameById.get(item.guestId.toString()) ?? "Guest", eventId: item.eventId,
      eventTitle: byEvent.find((event) => event.eventId === item.eventId)?.title ?? "Wedding event", response: item.response,
      headcount: item.response === "ACCEPTED" ? item.headcount ?? defaultHeadcount : 0, respondedAt: item.respondedAt ?? null,
    }));
    return NextResponse.json({ success: true, message: "RSVP summary loaded", data: { invitedGuests: guestIds.size, accepted: byEvent.reduce((total, event) => total + event.accepted, 0), declined: byEvent.reduce((total, event) => total + event.declined, 0), pending: byEvent.reduce((total, event) => total + event.pending, 0), events: byEvent, guestResponses } });
  } catch (error) { return errorResponse(error); }
}
