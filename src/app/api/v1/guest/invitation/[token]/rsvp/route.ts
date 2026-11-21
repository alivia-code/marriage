import { NextRequest, NextResponse } from "next/server";
import mongoose, { Types } from "mongoose";
import { z } from "zod";
import { assertSameOrigin, enforceAuthRateLimit } from "@/server/auth/session";
import { GuestRsvpModel } from "@/server/db/models/guest-rsvp";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";
import { getAuthorizedGuestInvitation, getInvitationResponses, markInvitationRsvpSaved } from "@/modules/invitations/services/guest-invitation";

type RouteProps = { params: Promise<{ token: string }> };
const submissionSchema = z.object({ responses: z.array(z.object({ guestId: z.string().regex(/^[a-f\d]{24}$/i), eventId: z.string().min(1).max(64), response: z.enum(["ACCEPTED", "DECLINED"]) })).min(1).max(100) });

export async function GET(_request: NextRequest, { params }: RouteProps) {
  try {
    const { token } = await params;
    const invitation = await getAuthorizedGuestInvitation(token);
    const responses = await getInvitationResponses(invitation);
    return NextResponse.json({ success: true, message: "RSVP responses loaded", data: { guests: invitation.guests, events: invitation.events, responses, locked: false, submittedAt: invitation.rsvpSubmittedAt ?? null } });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: NextRequest, { params }: RouteProps) {
  try {
    assertSameOrigin(request);
    const { token } = await params;
    const invitation = await getAuthorizedGuestInvitation(token);
    const input = submissionSchema.parse(await readJson(request));
    const pairs = input.responses.map((item) => `${item.guestId}:${item.eventId}`);
    if (new Set(pairs).size !== pairs.length) throw new ApiError({ code: "DUPLICATE_RSVP", message: "Each guest and event can only appear once per submission.", status: 422 });
    const guestIds = new Set(invitation.guestIds);
    const eventIds = new Set(invitation.events.map((event) => event.id));
    if (input.responses.some((item) => !guestIds.has(item.guestId) || !eventIds.has(item.eventId))) {
      throw new ApiError({ code: "INVITATION_SCOPE_VIOLATION", message: "You can only respond for guests and events on this invitation.", status: 403 });
    }
    await enforceAuthRateLimit(request, "guest-rsvp", token, 20);
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        await markInvitationRsvpSaved(invitation.weddingId, invitation.invitationId, token, session);
        await GuestRsvpModel.bulkWrite(input.responses.map((item) => ({
          updateOne: {
            filter: { weddingId: new Types.ObjectId(invitation.weddingId), guestId: new Types.ObjectId(item.guestId), eventId: item.eventId },
            update: { $set: { response: item.response, respondedAt: new Date() } },
            upsert: true,
          },
        })), { session });
      });
    } finally { await session.endSession(); }
    const responses = await getInvitationResponses(invitation);
    return NextResponse.json({ success: true, message: "Your RSVP has been saved", data: { responses, locked: false } });
  } catch (error) { return errorResponse(error); }
}
