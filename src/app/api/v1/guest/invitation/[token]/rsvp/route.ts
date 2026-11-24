import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { assertSameOrigin, enforceAuthRateLimit } from "@/server/auth/session";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";
import { getAuthorizedGuestInvitation, getInvitationResponses, saveInvitationResponses } from "@/modules/invitations/services/guest-invitation";
import { defaultHeadcount, resolveRsvpHeadcount } from "@/modules/guests/domain/headcount";

type RouteProps = { params: Promise<{ token: string }> };
const submissionSchema = z.object({ responses: z.array(z.object({
  guestId: z.string().regex(/^[a-f\d]{24}$/i), eventId: z.string().min(1).max(64),
  response: z.enum(["ACCEPTED", "DECLINED"]), headcount: z.int().nonnegative().optional(),
})).min(1).max(100) });

export async function GET(_request: NextRequest, { params }: RouteProps) {
  try {
    const { token } = await params;
    const invitation = await getAuthorizedGuestInvitation(token);
    const state = await getInvitationResponses(invitation);
    return NextResponse.json({ success: true, message: "RSVP responses loaded", data: { guests: invitation.guests, events: invitation.events, ...state, locked: false, submittedAt: invitation.rsvpSubmittedAt ?? null } });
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
    const allowances = new Map(invitation.guests.map((guest) => [guest.id, guest.allowedHeadcount]));
    const replies = input.responses.map((item) => {
      const allowance = allowances.get(item.guestId) ?? defaultHeadcount;
      const headcount = resolveRsvpHeadcount(item.response, item.headcount, allowance);
      if (headcount === null) throw new ApiError({ code: "INVALID_RSVP_HEADCOUNT", status: 422,
        message: item.response === "DECLINED" ? "A declined RSVP must have zero attendees." : `Enter a whole number from 1 to ${allowance} for this RSVP.` });
      return { ...item, headcount };
    });
    await enforceAuthRateLimit(request, "guest-rsvp", token, 20);
    const session = await mongoose.startSession();
    try {
      const save = () => session.withTransaction(() => saveInvitationResponses(invitation, token, replies, session));
      try {
        await save();
      } catch (error) {
        // Concurrent upserts can contend on the unique guest/event index before a row exists.
        if (!(error && typeof error === "object" && "code" in error && error.code === 11000)) throw error;
        await save();
      }
    } finally { await session.endSession(); }
    const state = await getInvitationResponses(invitation);
    return NextResponse.json({ success: true, message: "Your RSVP has been saved", data: { ...state, locked: false } });
  } catch (error) { return errorResponse(error); }
}
