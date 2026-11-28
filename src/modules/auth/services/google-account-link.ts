import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { env, googleSignInEnabled } from "@/config/env";
import { AccountModel } from "@/server/db/models/account";
import { workspaceInvitationReturnPath } from "@/modules/auth/workspace-invitation-return";

const linkLifetimeSeconds = 300;
const verifyEmailMessage = "Verify this account’s email by resetting its password, then start Google sign-in again.";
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
  const linked = await AccountModel.findOne({ googleSubject: subject })
    .select("_id accountStatus authVersion email +emailVerifiedFor +passwordHash +passwordEmailVerifiedFor");
  if (linked) {
    if (linked.accountStatus !== "ACTIVE") return { error: "This account is unavailable." };
    const authoritativeAddress = authoritative && linked.email === email;
    if (linked.passwordHash && linked.passwordEmailVerifiedFor !== linked.email && !authoritativeAddress) {
      return { error: verifyEmailMessage };
    }
    if (authoritativeAddress && linked.emailVerifiedFor !== email) {
      await AccountModel.updateOne({ _id: linked._id, accountStatus: "ACTIVE", googleSubject: subject, email }, { $set: { emailVerifiedFor: email } });
    }
    return { accountId: linked._id.toString(), authVersion: linked.authVersion ?? 0 };
  }

  const existing = await AccountModel.findOne({ email }).select("email authVersion accountStatus +googleSubject +emailVerifiedFor");
  if (!existing) {
    const created = await AccountModel.create({
      fullName: profile.name ?? email.split("@")[0], email, googleSubject: subject,
      ...(authoritative ? { emailVerifiedFor: email } : {}),
    });
    return { accountId: created._id.toString(), authVersion: 0 };
  }
  if (existing.accountStatus !== "ACTIVE") return { error: "This account is unavailable." };
  if (existing.googleSubject && existing.googleSubject !== subject) return { error: "Google sign-in could not be linked to this account." };

  const link = { accountId: existing._id.toString(), email, subject, returnTo };
  if (existing.googleSubject === subject) return { error: "Start Google sign-in again to use the linked account." };
  if (existing.emailVerifiedFor !== email) {
    return { error: verifyEmailMessage };
  }
  return { pendingLink: link };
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
  passwordHash: string,
) {
  // Compare the current account state in the write so concurrent links and password
  // resets cannot overwrite a different Google identity or reuse an old password.
  try {
    const updated = await AccountModel.findOneAndUpdate({
      _id: link.accountId,
      email: link.email,
      accountStatus: "ACTIVE",
      googleSubject: null,
      emailVerifiedFor: link.email,
      passwordHash,
    }, {
      $set: { googleSubject: link.subject, passwordEmailVerifiedFor: link.email },
      $inc: { authVersion: 1 },
    }, { new: true }).select("authVersion");
    return updated?.authVersion;
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === 11000) return undefined;
    throw error;
  }
}
