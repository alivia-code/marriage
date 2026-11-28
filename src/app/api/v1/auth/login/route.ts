import argon2 from "argon2";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { connectToDatabase } from "@/server/db/mongodb";
import { AccountModel } from "@/server/db/models/account";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { assertSameOrigin, createSession, enforceAuthRateLimit } from "@/server/auth/session";
import { readJson } from "@/server/http/read-json";
import { googleLinkCookie, googleLinkCookieOptions, linkGoogleAccount, readGoogleLink } from "@/modules/auth/services/google-account-link";

const invalidAccountHash = "$argon2id$v=19$m=65536,t=3,p=4$je5rHFPtGYBc0tHkzmVgqg$PI17Wzzbxh/nG3P1vv4lJilKBejlF7KwL28kny0jghA";

const schema = z.object({ identifier: z.string().trim().min(1).max(254), password: z.string().min(1).max(128), linkGoogle: z.literal(true).optional() });

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const input = schema.parse(await readJson(request));
    const pendingLink = input.linkGoogle ? readGoogleLink(request.cookies.get(googleLinkCookie)?.value) : null;
    if (input.linkGoogle && !pendingLink) {
      throw new ApiError({ code: "GOOGLE_LINK_EXPIRED", message: "This linking request is invalid or expired. Start Google sign-in again.", status: 400 });
    }
    await connectToDatabase();
    await enforceAuthRateLimit(request, "login", "", 40, "ip");
    const account = await AccountModel.findOne({
      $or: [{ phoneNumber: input.identifier }, { email: input.identifier.toLowerCase() }],
      accountStatus: "ACTIVE",
    }).select("fullName phoneNumber email authVersion +passwordHash +googleSubject +passwordEmailVerifiedFor");
    await enforceAuthRateLimit(request, "login", account ? `account:${account.id}` : `identifier:${input.identifier}`, 10, "identifier");
    const passwordHash = account?.googleSubject && (!account.email || account.passwordEmailVerifiedFor !== account.email)
      ? undefined : account?.passwordHash;
    const passwordMatches = await argon2.verify(passwordHash ?? invalidAccountHash, input.password).catch(() => false);
    if (!account || !passwordHash || !passwordMatches) {
      throw new ApiError({ code: "INVALID_CREDENTIALS", message: "The supplied credentials are invalid.", status: 401 });
    }
    const authVersion = pendingLink
      ? account.id === pendingLink.accountId ? await linkGoogleAccount(pendingLink, passwordHash) : undefined
      : account.authVersion ?? 0;
    if (authVersion == null) {
      throw new ApiError({ code: "GOOGLE_LINK_FAILED", message: "Use the Make My Marriage account that matches your Google email, or start Google sign-in again.", status: 409 });
    }
    const response = NextResponse.json({ success: true, message: "Login successful", data: {
      user: { id: account.id, fullName: account.fullName, phoneNumber: account.phoneNumber, email: account.email },
      ...(pendingLink ? { returnTo: pendingLink.returnTo || "/dashboard" } : {}),
    } });
    await createSession(account.id, authVersion, response);
    if (request.cookies.has(googleLinkCookie)) {
      response.cookies.set(googleLinkCookie, "", { ...googleLinkCookieOptions, maxAge: 0 });
    }
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
