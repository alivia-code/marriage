import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { env } from "@/config/env";
import { errorResponse } from "@/server/errors/api-error";

const cookieName = "mmm_google_state";
const verifierCookieName = "mmm_google_verifier";
const returnCookieName = "mmm_google_return";
const callbackPath = "/api/v1/auth/google/callback";

export async function GET(request: NextRequest) {
  try {
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
      const loginUrl = new URL("/login", request.nextUrl.origin);
      loginUrl.searchParams.set("auth_error", "Google sign-in is not configured.");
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
    const returnTo = request.nextUrl.searchParams.get("return_to") ?? "";
    const safeReturnTo = /^\/wedding-admin-invitation\/[A-Za-z0-9_-]{43}$/.test(returnTo) ? returnTo : "";
    response.cookies.set(returnCookieName, safeReturnTo, { httpOnly: true, secure: env.NODE_ENV === "production", sameSite: "lax", path: callbackPath, maxAge: 600 });
    return response;
  } catch (error) { return errorResponse(error); }
}
