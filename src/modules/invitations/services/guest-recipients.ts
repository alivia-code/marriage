import { Types, type ClientSession } from "mongoose";
import { z } from "zod";
import { getEligibleEventsForGuests } from "@/modules/guests/services/event-assignments";
import { FamilyGroupModel } from "@/server/db/models/family-group";
import { GuestModel } from "@/server/db/models/guest";
import { ApiError } from "@/server/errors/api-error";
import { defaultHeadcount } from "@/modules/guests/domain/headcount";

export const guestRecipientSchema = z.object({
  recipientType: z.enum(["GUEST", "FAMILY"]),
  recipientId: z.string().regex(/^[a-f\d]{24}$/i),
});

export async function getGuestInvitationEligibility(weddingId: string, input: z.infer<typeof guestRecipientSchema>, session?: ClientSession) {
  const recipientId = new Types.ObjectId(input.recipientId);
  if (input.recipientType === "FAMILY" && !await FamilyGroupModel.exists({ _id: recipientId, weddingId }).session(session ?? null)) {
    throw new ApiError({ code: "RECIPIENT_NOT_FOUND", message: "Family group not found.", status: 404 });
  }
  const members = await GuestModel.find({
    weddingId,
    status: "ACTIVE",
    ...(input.recipientType === "GUEST" ? { _id: recipientId } : { familyGroupId: recipientId }),
  }).select("_id allowedHeadcount").session(session ?? null).lean();
  if (input.recipientType === "GUEST" && !members.length) throw new ApiError({ code: "RECIPIENT_NOT_FOUND", message: "Guest not found.", status: 404 });
  const guestIds = members.map((guest) => guest._id);
  const byGuest = await getEligibleEventsForGuests(weddingId, guestIds, session);
  const eligibleEventIds = [...(byGuest.get(guestIds[0]?.toString()) ?? [])]
    .filter((eventId) => guestIds.every((id) => byGuest.get(id.toString())?.has(eventId)));
  return { recipientId, guestIds, eligibleEventIds,
    guestAllowances: members.map((guest) => ({ guestId: guest._id, headcount: guest.allowedHeadcount ?? defaultHeadcount })) };
}
