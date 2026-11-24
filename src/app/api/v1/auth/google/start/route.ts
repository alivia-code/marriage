import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { env } from "@/config/env";
import { errorResponse } from "@/server/errors/api-error";
import { googleLinkCookie, googleLinkCookieOptions, googleReturnPath } from "@/modules/auth/services/google-account-link";

const cookieName = "mmm_google_state";
const verifierCookieName = "mmm_google_verifier";
const returnCookieName = "mmm_google_return";
const callbackPath = "/api/v1/auth/google/callback";

export async function GET(request: NextRequest) {
  try {
    const returnTo = googleReturnPath(request.nextUrl.searchParams.get("return_to") ?? undefined);
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
      const loginUrl = new URL("/login", request.nextUrl.origin);
      loginUrl.searchParams.set("auth_error", "Google sign-in is not configured.");
      if (returnTo) loginUrl.searchParams.set("return_to", returnTo);
      return NextResponse.redirect(loginUrl);
    }
    const state = randomBytes(32).toString("base64url");
    const verifier = randomBytes(32).toString("base64url");
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    const baseUrl = (env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin).replace(/\/$/, "");
    const redirectUri = `${baseUrl}${callbackPath}`;
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", "openid email profile");
    url.searchParams.set("state", state);
    url.searchParams.set("code_challenge", challenge);
    url.searchParams.set("code_challenge_method", "S256");
    url.searchParams.set("prompt", "select_account");
    const response = NextResponse.redirect(url);
    response.cookies.set(cookieName, state, { httpOnly: true, secure: env.NODE_ENV === "production", sameSite: "lax", path: callbackPath, maxAge: 600 });
    response.cookies.set(verifierCookieName, verifier, { httpOnly: true, secure: env.NODE_ENV === "production", sameSite: "lax", path: callbackPath, maxAge: 600 });
    response.cookies.set(returnCookieName, returnTo, { httpOnly: true, secure: env.NODE_ENV === "production", sameSite: "lax", path: callbackPath, maxAge: 600 });
    response.cookies.set(googleLinkCookie, "", { ...googleLinkCookieOptions, maxAge: 0 });
    return response;
  } catch (error) { return errorResponse(error); }
}
