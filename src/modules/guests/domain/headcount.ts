import { z } from "zod";

export const allowedHeadcountSchema = z.int().positive("Enter a whole number of at least 1.");
export const defaultHeadcount = 1;

type InvitationScope = {
  guestIds: readonly { toString(): string }[];
  eventIds: readonly string[];
  guestAllowances?: readonly { guestId: { toString(): string }; headcount: number }[] | null;
};

export function activeHeadcountsByEvent(invitations: readonly InvitationScope[]) {
  const byEvent = new Map<string, Map<string, number>>();
  for (const invitation of invitations) {
    const allowances = new Map(invitation.guestAllowances?.map(({ guestId, headcount }) => [guestId.toString(), headcount]));
    for (const eventId of invitation.eventIds) {
      const byGuest = byEvent.get(eventId) ?? new Map<string, number>();
      byEvent.set(eventId, byGuest);
      for (const id of invitation.guestIds) {
        const guestId = id.toString();
        byGuest.set(guestId, Math.max(byGuest.get(guestId) ?? 0, allowances.get(guestId) ?? defaultHeadcount));
      }
    }
  }
  return byEvent;
}

export function isProtectedRsvp(acceptedHeadcount: number, linkAllowance: number, activeAllowance: number) {
  return linkAllowance < acceptedHeadcount && acceptedHeadcount <= activeAllowance;
}

export function resolveRsvpHeadcount(response: "ACCEPTED" | "DECLINED", headcount: number | undefined, allowance: number) {
  const count = headcount ?? (response === "ACCEPTED" ? 1 : 0);
  if (!Number.isSafeInteger(count) || (response === "ACCEPTED" ? count < 1 || count > allowance : count !== 0)) return null;
  return count;
}
