import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { env } from "@/config/env";
import { connectToDatabase } from "@/server/db/mongodb";
import { createSession } from "@/server/auth/session";
import { createGoogleLink, googleLinkCookie, googleLinkCookieOptions, googleReturnPath, resolveGoogleAccount } from "@/modules/auth/services/google-account-link";

const cookieName = "mmm_google_state";
const verifierCookieName = "mmm_google_verifier";
const returnCookieName = "mmm_google_return";
const callbackPath = "/api/v1/auth/google/callback";
const tokenSchema = z.object({ access_token: z.string().min(1), token_type: z.string().min(1) });
const userSchema = z.object({
  sub: z.string().min(1).max(255),
  email: z.email().max(254),
  email_verified: z.literal(true),
  hd: z.string().trim().min(1).optional(),
  name: z.string().trim().min(1).max(120).optional(),
});

function safeStateMatches(expected: string | undefined, actual: string | null) {
  if (!expected || !actual || !/^[A-Za-z0-9_-]{43}$/.test(actual) || !/^[A-Za-z0-9_-]{43}$/.test(expected)) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(actual));
}

function redirectAndClearOAuth(url: URL) {
  const response = NextResponse.redirect(url, { headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
  response.cookies.set(cookieName, "", { httpOnly: true, secure: env.NODE_ENV === "production", sameSite: "lax", path: callbackPath, maxAge: 0 });
  response.cookies.set(verifierCookieName, "", { httpOnly: true, secure: env.NODE_ENV === "production", sameSite: "lax", path: callbackPath, maxAge: 0 });
  response.cookies.set(returnCookieName, "", { httpOnly: true, secure: env.NODE_ENV === "production", sameSite: "lax", path: callbackPath, maxAge: 0 });
  return response;
}

export async function GET(request: NextRequest) {
  const baseUrl = (env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin).replace(/\/$/, "");
  const returnTo = googleReturnPath(request.cookies.get(returnCookieName)?.value);
  function loginRedirect(message?: string) {
    const url = new URL("/login", baseUrl);
    if (message) url.searchParams.set("auth_error", message);
    if (returnTo) url.searchParams.set("return_to", returnTo);
    return url;
  }
  function fail(message: string) {
    const response = redirectAndClearOAuth(loginRedirect(message));
    response.cookies.set(googleLinkCookie, "", { ...googleLinkCookieOptions, maxAge: 0 });
    return response;
  }

  try {
    const { code, state, error } = Object.fromEntries(request.nextUrl.searchParams.entries());
    if (error || !safeStateMatches(request.cookies.get(cookieName)?.value, state ?? null)) return fail("Google sign-in was cancelled or could not be verified.");
    if (!code || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return fail("Google sign-in is unavailable. Please try again.");
    const verifier = request.cookies.get(verifierCookieName)?.value;
    if (!verifier || !/^[A-Za-z0-9_-]{43}$/.test(verifier)) return fail("Google sign-in could not be verified. Please try again.");
    const redirectUri = `${baseUrl}${callbackPath}`;
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: redirectUri, grant_type: "authorization_code", code_verifier: verifier }),
      signal: AbortSignal.timeout(10_000),
    });
    const token = tokenSchema.safeParse(await tokenResponse.json());
    if (!tokenResponse.ok || !token.success || token.data.token_type.toLowerCase() !== "bearer") return fail("Google could not verify this sign-in.");
    const profileResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: `Bearer ${token.data.access_token}` }, signal: AbortSignal.timeout(10_000) });
    const profile = userSchema.safeParse(await profileResponse.json());
    if (!profileResponse.ok || !profile.success) return fail("A verified Google email is required to sign in.");

    await connectToDatabase();
    const result = await resolveGoogleAccount(profile.data, returnTo);
    if (result.error !== undefined) return fail(result.error);
    if (result.pendingLink) {
      const url = loginRedirect();
      url.searchParams.set("google_link", "1");
      const response = redirectAndClearOAuth(url);
      response.cookies.set(googleLinkCookie, createGoogleLink(result.pendingLink, env.GOOGLE_CLIENT_SECRET), googleLinkCookieOptions);
      return response;
    }
    const response = redirectAndClearOAuth(new URL(returnTo || "/dashboard", baseUrl));
    response.cookies.set(googleLinkCookie, "", { ...googleLinkCookieOptions, maxAge: 0 });
    await createSession(result.accountId, result.authVersion, response);
    return response;
  } catch {
    return fail("Google sign-in could not be completed. Please try again.");
  }
}
