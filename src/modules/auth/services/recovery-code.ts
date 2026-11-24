import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";

export const recoveryPhoneSchema = z.string().trim().regex(/^\+[1-9]\d{7,14}$/);
export const recoveryCodeSchema = z.string().max(64)
  .transform((value) => value.replace(/[\s-]/g, "").toUpperCase())
  .pipe(z.string().regex(/^[A-F0-9]{32}$/));
export const phoneOnlyAccount = { accountStatus: "ACTIVE" as const, email: { $in: [null, ""] } };

export const hashRecoveryCode = (code: string) => createHash("sha256").update(code).digest("hex");

export function issueRecoveryCode() {
  const raw = randomBytes(16).toString("hex").toUpperCase();
  return {
    code: [raw.slice(0, 8), raw.slice(8, 16), raw.slice(16, 24), raw.slice(24)].join("-"),
    hash: hashRecoveryCode(raw),
  };
}
