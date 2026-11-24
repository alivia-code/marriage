import { createHash, randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { AccountModel } from "@/server/db/models/account";
import { SessionModel } from "@/server/db/models/session";
import { AuthRateLimitModel } from "@/server/db/models/auth-rate-limit";
import { ApiError } from "@/server/errors/api-error";

export const SESSION_COOKIE = "mmm_session";
const sessionLifetimeSeconds = 60 * 60 * 24 * 14;
const hashToken = (value: string) => createHash("sha256").update(value).digest("hex");

export async function createSession(accountId: string, response: NextResponse) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + sessionLifetimeSeconds * 1000);
  await SessionModel.create({ accountId, sessionTokenHash: hashToken(token), expiresAt });
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function getAuthenticatedAccount(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  return getAuthenticatedAccountFromToken(token);
}

export async function getAuthenticatedAccountFromToken(token: string | undefined) {
  if (!token) throw new ApiError({ code: "AUTHENTICATION_REQUIRED", message: "Authentication is required.", status: 401 });
  const session = await SessionModel.findOne({ sessionTokenHash: hashToken(token), expiresAt: { $gt: new Date() } }).lean();
  if (!session) throw new ApiError({ code: "AUTHENTICATION_REQUIRED", message: "Authentication is required.", status: 401 });
  const account = await AccountModel.findOne({ _id: session.accountId, accountStatus: "ACTIVE" }).select("fullName phoneNumber email +emailVerifiedFor").lean();
  if (!account) throw new ApiError({ code: "AUTHENTICATION_REQUIRED", message: "Authentication is required.", status: 401 });
  return account;
}

export async function invalidateSession(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (token) await SessionModel.deleteOne({ sessionTokenHash: hashToken(token) });
}

export function assertSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  let matches = false;
  try {
    matches = Boolean(origin) && new URL(origin!).origin === new URL(request.url).origin;
  } catch {
    matches = false;
  }
  if (!matches) {
    throw new ApiError({ code: "INVALID_ORIGIN", message: "Request origin could not be verified.", status: 403 });
  }
}

export async function enforceAuthRateLimit(request: Request, action: "login" | "register" | "guest-rsvp" | "guest-music" | "admin-invite" | "password-reset" | "recovery-code" | "recovery-code-generate", identifier: string, limit: number, scope: "pair" | "identifier" = "pair") {
  const forwardedFor = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const normalized = identifier.trim().toLowerCase();
  const key = hashToken(scope === "identifier" ? `${action}:identifier:${normalized}` : `${action}:${normalized}:${forwardedFor}`);
  const now = new Date();
  const windowMs = 15 * 60 * 1000;
  await AuthRateLimitModel.updateOne(
    { key, windowStartedAt: { $lte: new Date(now.getTime() - windowMs) } },
    { $set: { windowStartedAt: now, expiresAt: new Date(now.getTime() + windowMs), attempts: 0 } },
  );
  let record;
  try {
    record = await AuthRateLimitModel.findOneAndUpdate(
      { key },
      { $inc: { attempts: 1 }, $setOnInsert: { windowStartedAt: now, expiresAt: new Date(now.getTime() + windowMs) } },
      { upsert: true, new: true },
    );
  } catch (error) {
    if (!(error && typeof error === "object" && "code" in error && error.code === 11000)) throw error;
    record = await AuthRateLimitModel.findOneAndUpdate({ key }, { $inc: { attempts: 1 } }, { new: true });
  }
  if (!record || record.attempts > limit) {
    throw new ApiError({ code: "RATE_LIMIT_EXCEEDED", message: "Too many attempts. Try again in 15 minutes.", status: 429 });
  }
}
