import { NextRequest, NextResponse } from "next/server";
import { requireWeddingPlanner } from "@/modules/website/services/website-access";
import { GuestInvitationModel } from "@/server/db/models/guest-invitation";
import { GuestModel } from "@/server/db/models/guest";
import { GuestRsvpModel } from "@/server/db/models/guest-rsvp";
import { WeddingEventModel } from "@/server/db/models/wedding-event";
import { errorResponse } from "@/server/errors/api-error";

export async function GET(request: NextRequest, { params }: { params: Promise<{ weddingId: string }> }) {
  try {
    const { weddingId } = await params;
    await requireWeddingPlanner(request, weddingId);
    const [events, invitations] = await Promise.all([
      WeddingEventModel.find({ weddingId, isPublished: true }).select("eventKey publishedData").lean(),
      GuestInvitationModel.find({ weddingId, status: { $in: ["APPROVED", "SENT"] }, expiresAt: { $gt: new Date() } }).select("guestIds eventIds").lean(),
    ]);
    const eligiblePairs = new Set<string>();
    const guestIds = new Set<string>();
    for (const invitation of invitations) for (const guestId of invitation.guestIds) {
      const guestKey = guestId.toString(); guestIds.add(guestKey);
      for (const eventId of invitation.eventIds) eligiblePairs.add(`${guestKey}:${eventId}`);
    }
    const [responses, guests] = guestIds.size ? await Promise.all([
      GuestRsvpModel.find({ weddingId, guestId: { $in: [...guestIds] } }).select("guestId eventId response respondedAt").lean(),
      GuestModel.find({ weddingId, _id: { $in: [...guestIds] }, status: "ACTIVE" }).select("fullName").lean(),
    ]) : [[], []];
    const responseByPair = new Map(responses.map((item) => [`${item.guestId.toString()}:${item.eventId}`, item.response]));
    const guestNameById = new Map(guests.map((guest) => [guest._id.toString(), guest.fullName]));
    const byEvent = events.map((event) => {
      let invited = 0; let accepted = 0; let declined = 0;
      const suffix = `:${event.eventKey}`;
      for (const key of eligiblePairs) if (key.endsWith(suffix)) {
        invited++;
        const response = responseByPair.get(key);
        if (response === "ACCEPTED") accepted++;
        if (response === "DECLINED") declined++;
      }
      return { eventId: event.eventKey, title: event.publishedData?.title ?? "Wedding event", date: event.publishedData?.date ?? "", invited, accepted, declined, pending: invited - accepted - declined };
    });
    const guestResponses = responses.filter((item) => eligiblePairs.has(`${item.guestId.toString()}:${item.eventId}`)).map((item) => ({ guestId: item.guestId.toString(), guestName: guestNameById.get(item.guestId.toString()) ?? "Guest", eventId: item.eventId, eventTitle: byEvent.find((event) => event.eventId === item.eventId)?.title ?? "Wedding event", response: item.response, respondedAt: item.respondedAt ?? null }));
    return NextResponse.json({ success: true, message: "RSVP summary loaded", data: { invitedGuests: guestIds.size, accepted: byEvent.reduce((total, event) => total + event.accepted, 0), declined: byEvent.reduce((total, event) => total + event.declined, 0), pending: byEvent.reduce((total, event) => total + event.pending, 0), events: byEvent, guestResponses } });
  } catch (error) { return errorResponse(error); }
}
