import type { ClientSession, Types } from "mongoose";
import { GuestInvitationModel } from "@/server/db/models/guest-invitation";
import { WeddingEventModel } from "@/server/db/models/wedding-event";
import { WeddingModel } from "@/server/db/models/wedding";
import { ApiError } from "@/server/errors/api-error";
import { loadGuestEmailApproval, withGuestDeliveryGuard } from "./guest-delivery";
import { getGuestInvitationEligibility } from "./guest-recipients";
import { invitationExpiry, invitationTokenHash, issueInvitationToken } from "./guest-invitation";

type InvitationInput = { recipientType: "GUEST" | "FAMILY"; recipientId: string; eventIds: string[] };

export function prepareGuestInvitation(weddingId: string, input: InvitationInput, adminId?: Types.ObjectId) {
  async function create(session?: ClientSession) {
    if (!await WeddingModel.exists({ _id: weddingId, status: "ACTIVE", websiteVisibility: "PUBLIC" }).session(session ?? null)) {
      throw new ApiError({ code: "WEBSITE_NOT_PUBLIC", message: "Publish the wedding website before creating guest invitations.", status: 409 });
    }
    if (new Set(input.eventIds).size !== input.eventIds.length) throw new ApiError({ code: "INVALID_EVENTS", message: "An event may only be selected once.", status: 422 });
    const { recipientId, guestIds, guestAllowances, eligibleEventIds } = await getGuestInvitationEligibility(weddingId, input, session);
    if (!guestIds.length) throw new ApiError({ code: "RECIPIENT_EMPTY", message: "Family group has no guests.", status: 422 });
    const events = await WeddingEventModel.find({ weddingId, eventKey: { $in: input.eventIds }, isPublished: true })
      .select("publishedData.date").session(session ?? null).lean();
    if (events.length !== input.eventIds.length) throw new ApiError({ code: "INVALID_EVENTS", message: "Choose only events that are already published.", status: 422 });
    if (input.eventIds.some((eventId) => !eligibleEventIds.includes(eventId))) {
      throw new ApiError({ code: "GUEST_EVENT_ASSIGNMENT_MISMATCH", message: "Choose events assigned to every guest on this invitation.", status: 422 });
    }
    const values = { weddingId, recipientType: input.recipientType, recipientId, guestIds, guestAllowances, eventIds: input.eventIds };
    if (!adminId) {
      const invitation = await GuestInvitationModel.create({ ...values, status: "PENDING_APPROVAL" });
      return { invitationId: invitation.id as string, status: invitation.status };
    }
    const approval = await loadGuestEmailApproval(weddingId, guestIds, session);
    if (approval.recipients.length !== guestIds.length) throw new ApiError({ code: "RECIPIENT_CHANGED", message: "The guest list changed. Select the recipients again.", status: 409 });
    const token = issueInvitationToken();
    const expiresAt = invitationExpiry(events.map((event) => event.publishedData!.date));
    const [invitation] = await GuestInvitationModel.create([{
      ...values, status: "APPROVED", approvedBy: adminId, approvedAt: new Date(), expiresAt,
      tokenHash: invitationTokenHash(token), approvedEmailFingerprint: approval.fingerprint, approvedEmails: approval.emails,
    }], { session });
    return { invitationId: invitation.id as string, status: invitation.status, token, expiresAt };
  }
  return adminId ? withGuestDeliveryGuard(weddingId, create) : create();
}
