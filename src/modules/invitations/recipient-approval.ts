import { createHash } from "node:crypto";

type Recipient = { guestId: string; email?: string | null; revision?: number };

export const normalizeRecipientAddress = (email?: string | null) => email?.trim().toLowerCase() ?? "";

export function recipientApproval(recipients: readonly Recipient[]) {
  const snapshot = recipients.map(({ guestId, email, revision }) => [guestId, normalizeRecipientAddress(email), revision ?? 0] as const)
    .sort(([a], [b]) => a.localeCompare(b));
  return {
    fingerprint: createHash("sha256").update(JSON.stringify(snapshot)).digest("hex"),
    emails: [...new Set(snapshot.map(([, email]) => email).filter(Boolean))].sort(),
  };
}
