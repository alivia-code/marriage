import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { env, googleSignInEnabled } from "@/config/env";
import { AccountModel } from "@/server/db/models/account";
import { workspaceInvitationReturnPath } from "@/modules/auth/workspace-invitation-return";

const linkLifetimeSeconds = 300;
export const googleLinkCookie = "mmm_google_link";
export const googleLinkCookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
  maxAge: linkLifetimeSeconds,
} as const;

export const googleReturnPath = workspaceInvitationReturnPath;

const pendingLinkSchema = z.object({
  accountId: z.string().regex(/^[a-f0-9]{24}$/),
  email: z.email().max(254),
  subject: z.string().min(1).max(255),
  returnTo: z.string().refine((value) => !value || Boolean(googleReturnPath(value))),
  expiresAt: z.number().int(),
});
type PendingLink = z.infer<typeof pendingLinkSchema>;

function isGoogleAuthoritative(email: string, hostedDomain?: string) {
  return email.endsWith("@gmail.com") || Boolean(hostedDomain);
}

export async function resolveGoogleAccount(
  profile: { sub: string; email: string; email_verified: true; hd?: string; name?: string },
  returnTo: string,
) {
  const subject = profile.sub;
  const email = profile.email.toLowerCase();
  const authoritative = isGoogleAuthoritative(email, profile.hd);
  const linked = await AccountModel.findOne({ googleSubject: subject }).select("_id accountStatus email +emailVerifiedFor");
  if (linked) {
    if (linked.accountStatus !== "ACTIVE") return { error: "This account is unavailable." };
    if (authoritative && linked.email === email && linked.emailVerifiedFor !== email) {
      await AccountModel.updateOne({ _id: linked._id, accountStatus: "ACTIVE", googleSubject: subject, email }, { $set: { emailVerifiedFor: email } });
    }
    return { accountId: linked._id.toString() };
  }

  const existing = await AccountModel.findOne({ email }).select("+googleSubject accountStatus");
  if (!existing) {
    const created = await AccountModel.create({
      fullName: profile.name ?? email.split("@")[0], email, googleSubject: subject,
      ...(authoritative ? { emailVerifiedFor: email } : {}),
    });
    return { accountId: created._id.toString() };
  }
  if (existing.accountStatus !== "ACTIVE") return { error: "This account is unavailable." };
  if (existing.googleSubject && existing.googleSubject !== subject) return { error: "Google sign-in could not be linked to this account." };

  const link = { accountId: existing._id.toString(), email, subject, returnTo };
  if (existing.googleSubject === subject) return { accountId: link.accountId };
  if (!authoritative) return { pendingLink: link };

  const accountId = await linkGoogleAccount(link);
  return accountId ? { accountId } : { error: "Google sign-in could not be linked to this account. Please try again." };
}

function signature(payload: string, secret: string) {
  return createHmac("sha256", secret).update("mmm:google-account-link:v1:").update(payload).digest();
}

export function createGoogleLink(data: Omit<PendingLink, "expiresAt">, secret: string) {
  const link = pendingLinkSchema.parse({ ...data, expiresAt: Date.now() + linkLifetimeSeconds * 1000 });
  const payload = Buffer.from(JSON.stringify(link)).toString("base64url");
  return `${payload}.${signature(payload, secret).toString("base64url")}`;
}

export function readGoogleLink(value: string | undefined) {
  const secret = env.GOOGLE_CLIENT_SECRET;
  if (!googleSignInEnabled || !secret || !value) return null;
  const match = /^([A-Za-z0-9_-]{1,1800})\.([A-Za-z0-9_-]{43})$/.exec(value);
  if (!match) return null;
  const [, payload, mac] = match;
  const digest = Buffer.from(mac, "base64url");
  if (!timingSafeEqual(digest, signature(payload, secret))) return null;

  try {
    const link = pendingLinkSchema.parse(JSON.parse(Buffer.from(payload, "base64url").toString("utf8")));
    return link.expiresAt > Date.now() ? link : null;
  } catch {
    return null;
  }
}

export async function linkGoogleAccount(
  link: Pick<PendingLink, "accountId" | "email" | "subject">,
  passwordHash?: string,
) {
  // Compare the current account state in the write so concurrent links and password
  // resets cannot overwrite a different Google identity or reuse an old password.
  try {
    const updated = await AccountModel.findOneAndUpdate({
      _id: link.accountId,
      email: link.email,
      accountStatus: "ACTIVE",
      googleSubject: { $in: [null, link.subject] },
      ...(passwordHash === undefined ? {} : { passwordHash }),
    }, { $set: { googleSubject: link.subject, ...(passwordHash === undefined ? { emailVerifiedFor: link.email } : {}) } }, { new: true }).select("_id");
    return updated?._id.toString();
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === 11000) return undefined;
    throw error;
  }
}
