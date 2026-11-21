import { createHash, randomBytes } from "node:crypto";
import { Types } from "mongoose";
import type { ClientSession } from "mongoose";
import { connectToDatabase } from "@/server/db/mongodb";
import { GuestModel } from "@/server/db/models/guest";
import { GuestInvitationModel } from "@/server/db/models/guest-invitation";
import { GuestRsvpModel } from "@/server/db/models/guest-rsvp";
import { WebsitePublicationModel } from "@/server/db/models/website-publication";
import { WeddingModel } from "@/server/db/models/wedding";
import { ApiError } from "@/server/errors/api-error";
import { websiteContentSchema } from "@/modules/website/website-content";

const hashInvitationToken = (token: string) => createHash("sha256").update(token).digest("hex");
export const issueInvitationToken = () => randomBytes(32).toString("base64url");

export async function getAuthorizedGuestInvitation(token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw new ApiError({ code: "INVITATION_NOT_FOUND", message: "Invitation not found.", status: 404 });
  await connectToDatabase();
  const invitation = await GuestInvitationModel.findOne({
    tokenHash: hashInvitationToken(token), status: { $in: ["APPROVED", "SENT"] }, expiresAt: { $gt: new Date() },
  }).lean();
  if (!invitation) throw new ApiError({ code: "INVITATION_NOT_FOUND", message: "Invitation not found.", status: 404 });
  const wedding = await WeddingModel.findOne({ _id: invitation.weddingId, status: "ACTIVE" }).select("slug weddingTitle").lean();
  const publication = await WebsitePublicationModel.findOne({ weddingId: invitation.weddingId, isCurrent: true }).select("publishedContent").lean();
  if (!wedding || !publication) throw new ApiError({ code: "INVITATION_NOT_FOUND", message: "Invitation not found.", status: 404 });
  const parsed = websiteContentSchema.safeParse(publication.publishedContent);
  if (!parsed.success) throw new ApiError({ code: "INVITATION_NOT_FOUND", message: "Invitation not found.", status: 404 });
  const guests = await GuestModel.find({ weddingId: invitation.weddingId, _id: { $in: invitation.guestIds } }).select("fullName").lean();
  const events = parsed.data.events.filter((event) => invitation.eventIds.includes(event.id));
  return {
    invitationId: invitation._id.toString(),
    weddingId: invitation.weddingId.toString(),
    guestIds: invitation.guestIds.map((id) => id.toString()),
    eventIds: invitation.eventIds,
    weddingSlug: wedding.slug,
    weddingTitle: wedding.weddingTitle,
    rsvpSubmittedAt: invitation.rsvpSubmittedAt ?? null,
    couple: parsed.data.couple,
    guests: guests.map((guest) => ({ id: guest._id.toString(), fullName: guest.fullName })),
    events,
  };
}

export async function getInvitationResponses(invitation: Awaited<ReturnType<typeof getAuthorizedGuestInvitation>>) {
  const activeEventIds = invitation.events.map((event) => event.id);
  if (!activeEventIds.length) return [];
  const records = await GuestRsvpModel.find({ weddingId: invitation.weddingId, guestId: { $in: invitation.guestIds }, eventId: { $in: activeEventIds } })
    .select("guestId eventId response respondedAt").lean();
  return records.map((record) => ({ guestId: record.guestId.toString(), eventId: record.eventId, response: record.response, respondedAt: record.respondedAt ?? null }));
}

export async function markInvitationRsvpSaved(weddingId: string, invitationId: string, token: string, session: ClientSession) {
  const invitation = await GuestInvitationModel.findOneAndUpdate(
    {
      _id: invitationId,
      weddingId,
      tokenHash: hashInvitationToken(token),
      status: { $in: ["APPROVED", "SENT"] },
      expiresAt: { $gt: new Date() },
    },
    { $set: { rsvpSubmittedAt: new Date() } },
    { new: true, session },
  ).select("_id").lean();
  if (!invitation) throw new ApiError({ code: "INVITATION_NOT_FOUND", message: "Invitation not found.", status: 404 });
}

export function invitationTokenHash(token: string) {
  return hashInvitationToken(token);
}

export function validGuestId(id: string) {
  return Types.ObjectId.isValid(id);
}
