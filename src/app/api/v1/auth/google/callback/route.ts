import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { env } from "@/config/env";
import { AccountModel } from "@/server/db/models/account";
import { connectToDatabase } from "@/server/db/mongodb";
import { createSession } from "@/server/auth/session";

const cookieName = "mmm_google_state";
const verifierCookieName = "mmm_google_verifier";
const returnCookieName = "mmm_google_return";
const callbackPath = "/api/v1/auth/google/callback";
const tokenSchema = z.object({ access_token: z.string().min(1), token_type: z.string().min(1) });
const userSchema = z.object({ sub: z.string().min(1), email: z.string().email().max(254), email_verified: z.boolean(), name: z.string().trim().min(1).max(120).optional() });

function safeStateMatches(expected: string | undefined, actual: string | null) {
  if (!expected || !actual || expected.length !== actual.length) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(actual));
}

function loginRedirect(request: NextRequest, message?: string) {
  const url = new URL("/login", env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin);
  if (message) url.searchParams.set("auth_error", message);
  const response = NextResponse.redirect(url);
  response.cookies.set(cookieName, "", { httpOnly: true, secure: env.NODE_ENV === "production", sameSite: "lax", path: callbackPath, maxAge: 0 });
  response.cookies.set(verifierCookieName, "", { httpOnly: true, secure: env.NODE_ENV === "production", sameSite: "lax", path: callbackPath, maxAge: 0 });
  response.cookies.set(returnCookieName, "", { httpOnly: true, secure: env.NODE_ENV === "production", sameSite: "lax", path: callbackPath, maxAge: 0 });
  return response;
}

export async function GET(request: NextRequest) {
  try {
    const { code, state, error } = Object.fromEntries(request.nextUrl.searchParams.entries());
    if (error || !safeStateMatches(request.cookies.get(cookieName)?.value, state ?? null)) return loginRedirect(request, "Google sign-in was cancelled or could not be verified.");
    if (!code || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return loginRedirect(request, "Google sign-in is not configured.");
    const verifier = request.cookies.get(verifierCookieName)?.value;
    if (!verifier || !/^[A-Za-z0-9_-]{43}$/.test(verifier)) return loginRedirect(request, "Google sign-in could not be verified. Please try again.");
    const baseUrl = (env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin).replace(/\/$/, "");
    const redirectUri = `${baseUrl}${callbackPath}`;
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: redirectUri, grant_type: "authorization_code", code_verifier: verifier }),
      signal: AbortSignal.timeout(10_000),
    });
    const token = tokenSchema.safeParse(await tokenResponse.json());
    if (!tokenResponse.ok || !token.success || token.data.token_type.toLowerCase() !== "bearer") return loginRedirect(request, "Google could not verify this sign-in.");
    const profileResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: `Bearer ${token.data.access_token}` }, signal: AbortSignal.timeout(10_000) });
    const profile = userSchema.safeParse(await profileResponse.json());
    if (!profileResponse.ok || !profile.success || !profile.data.email_verified) return loginRedirect(request, "A verified Google email is required to sign in.");

    await connectToDatabase();
    const email = profile.data.email.toLowerCase();
    let account = await AccountModel.findOne({ googleSubject: profile.data.sub }).select("+googleSubject");
    if (!account) {
      account = await AccountModel.findOne({ email }).select("+googleSubject");
      if (account?.googleSubject && account.googleSubject !== profile.data.sub) return loginRedirect(request, "This email is linked to a different Google account.");
      if (account) {
        account.googleSubject = profile.data.sub;
        await account.save();
      } else {
        account = await AccountModel.create({ fullName: profile.data.name ?? email.split("@")[0] ?? "Google user", email, googleSubject: profile.data.sub });
      }
    }
    if (account.accountStatus !== "ACTIVE") return loginRedirect(request, "This account is unavailable.");
    const returnTo = request.cookies.get(returnCookieName)?.value ?? "";
    const target = /^\/wedding-admin-invitation\/[A-Za-z0-9_-]{43}$/.test(returnTo) ? returnTo : "/dashboard";
    const dashboard = NextResponse.redirect(new URL(target, baseUrl));
    await createSession(account.id, dashboard);
    dashboard.cookies.set(cookieName, "", { httpOnly: true, secure: env.NODE_ENV === "production", sameSite: "lax", path: callbackPath, maxAge: 0 });
    dashboard.cookies.set(verifierCookieName, "", { httpOnly: true, secure: env.NODE_ENV === "production", sameSite: "lax", path: callbackPath, maxAge: 0 });
    dashboard.cookies.set(returnCookieName, "", { httpOnly: true, secure: env.NODE_ENV === "production", sameSite: "lax", path: callbackPath, maxAge: 0 });
    return dashboard;
  } catch (error) {
    if (process.env.NODE_ENV !== "production") console.error("Google OAuth callback failed", error);
    return loginRedirect(request, "Google sign-in could not be completed. Please try again.");
  }
}
