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
import { getInvitationEvents, websiteContentSchema } from "@/modules/website/website-content";
import { activeHeadcountsByEvent, defaultHeadcount, isProtectedRsvp, resolveRsvpHeadcount } from "@/modules/guests/domain/headcount";

const hashInvitationToken = (token: string) => createHash("sha256").update(token).digest("hex");
export const issueInvitationToken = () => randomBytes(32).toString("base64url");
export function invitationExpiry(dates: string[]) {
  return new Date(Math.max(Date.now(), ...dates.map((date) => Date.parse(date + "T23:59:59Z"))) + 30 * 24 * 60 * 60 * 1000);
}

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
  const events = getInvitationEvents(parsed.data, invitation.eventIds);
  const allowances = new Map(invitation.guestAllowances?.map(({ guestId, headcount }) => [guestId.toString(), headcount]));
  return {
    invitationId: invitation._id.toString(),
    weddingId: invitation.weddingId.toString(),
    guestIds: invitation.guestIds.map((id) => id.toString()),
    eventIds: invitation.eventIds,
    weddingSlug: wedding.slug,
    weddingTitle: wedding.weddingTitle,
    rsvpSubmittedAt: invitation.rsvpSubmittedAt ?? null,
    couple: parsed.data.couple,
    guests: guests.map((guest) => ({ id: guest._id.toString(), fullName: guest.fullName,
      allowedHeadcount: allowances.get(guest._id.toString()) ?? defaultHeadcount })),
    events,
  };
}

type AuthorizedInvitation = Awaited<ReturnType<typeof getAuthorizedGuestInvitation>>;
type RsvpRecord = { guestId: Types.ObjectId; eventId: string; response: string; headcount?: number | null };

async function getProtectedRsvpPairs(invitation: AuthorizedInvitation, records: RsvpRecord[], session?: ClientSession) {
  const allowances = new Map(invitation.guests.map((guest) => [guest.id, guest.allowedHeadcount]));
  const conflicts = records.filter((record) => record.response === "ACCEPTED" &&
    (record.headcount ?? defaultHeadcount) > (allowances.get(record.guestId.toString()) ?? defaultHeadcount));
  if (!conflicts.length) return [];
  const activeLinks = await GuestInvitationModel.find({
    weddingId: invitation.weddingId, status: { $in: ["APPROVED", "SENT"] }, expiresAt: { $gt: new Date() },
    guestIds: { $in: conflicts.map((reply) => reply.guestId) }, eventIds: { $in: conflicts.map((reply) => reply.eventId) },
  }).select("guestIds eventIds guestAllowances").session(session ?? null).lean();
  const byEvent = activeHeadcountsByEvent(activeLinks);
  return conflicts.flatMap((reply) => {
    const guestId = reply.guestId.toString();
    return isProtectedRsvp(reply.headcount ?? defaultHeadcount, allowances.get(guestId) ?? defaultHeadcount,
      byEvent.get(reply.eventId)?.get(guestId) ?? 0) ? [{ guestId, eventId: reply.eventId }] : [];
  });
}

export async function getInvitationResponses(invitation: AuthorizedInvitation) {
  const eventIds = invitation.events.map((event) => event.id);
  const records = eventIds.length ? await GuestRsvpModel.find({
    weddingId: invitation.weddingId, guestId: { $in: invitation.guestIds }, eventId: { $in: eventIds },
  }).select("guestId eventId response headcount respondedAt").lean() : [];
  const allowances = new Map(invitation.guests.map((guest) => [guest.id, guest.allowedHeadcount]));
  const responses = records.flatMap((record) => {
    const guestId = record.guestId.toString();
    const allowance = allowances.get(guestId) ?? defaultHeadcount;
    const count = record.response === "PENDING" ? 0 : resolveRsvpHeadcount(record.response, record.headcount ?? undefined, allowance);
    // Another valid link for this guest can have a different allowance.
    if (count === null) return [];
    return [{ guestId, eventId: record.eventId, response: record.response, headcount: count, respondedAt: record.respondedAt ?? null }];
  });
  return { responses, protectedPairs: await getProtectedRsvpPairs(invitation, records) };
}

export async function saveInvitationResponses(invitation: AuthorizedInvitation, token: string, replies: {
  guestId: string; eventId: string; response: "ACCEPTED" | "DECLINED"; headcount: number;
}[], session: ClientSession) {
  await markInvitationRsvpSaved(invitation.weddingId, invitation.invitationId, token, session);
  const pairs = replies.map((reply) => ({ guestId: new Types.ObjectId(reply.guestId), eventId: reply.eventId }));
  const weddingId = new Types.ObjectId(invitation.weddingId);
  const existing = await GuestRsvpModel.find({ weddingId, $or: pairs })
    .select("guestId eventId response headcount").session(session).lean();
  const protectedPairs = await getProtectedRsvpPairs(invitation, existing, session);
  if (protectedPairs.length) {
    throw new ApiError({ code: "RSVP_PROTECTED_BY_INVITATION", status: 409,
      message: "A reply was saved through an invitation with a larger allowance. Use that link to change it.", details: { protectedPairs } });
  }
  // The read and write share the transaction, so concurrent writes to a response force a recheck.
  await GuestRsvpModel.bulkWrite(replies.map((reply, index) => ({
    updateOne: {
      filter: { weddingId, ...pairs[index] },
      update: { $set: { response: reply.response, headcount: reply.headcount, respondedAt: new Date() } },
      upsert: true,
    },
  })), { session });
}

async function markInvitationRsvpSaved(weddingId: string, invitationId: string, token: string, session: ClientSession) {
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
