import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { registerHooks } from "node:module";
import test from "node:test";
import argon2 from "argon2";
import mongoose from "mongoose";
import { NextRequest } from "next/server.js";

const origin = "https://wedding.example.test";
const callbackPath = "/api/v1/auth/google/callback";
const invitation = "/wedding-admin-invitation/" + "a".repeat(43);
const clientSecret = "fixture-secret";
process.env.GOOGLE_CLIENT_ID = "fixture-client";
process.env.GOOGLE_CLIENT_SECRET = clientSecret;
process.env.NEXT_PUBLIC_APP_URL = origin;
process.env.MONGODB_URI = "mongodb://127.0.0.1/unused-test-database";
process.env.RESEND_API_KEY = "fixture-resend-key";
process.env.RESEND_FROM_EMAIL = "wedding@example.test";

// Exercise the real route handlers using Next's request/response classes. Stub the
// provider and model I/O so these tests never contact Google or any database.
// Node cannot detect Mongoose's dynamic CommonJS named exports the way Next can.
const mongooseShim = "data:text/javascript," + encodeURIComponent(`
  import mongoose from ${JSON.stringify(import.meta.resolve("mongoose"))};
  export default mongoose;
  export const { models, model, Schema, Types } = mongoose;
`);
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/server") return nextResolve("next/server.js", context);
    if (specifier === "mongoose") return nextResolve(mongooseShim, context);
    if (specifier === "server-only") return nextResolve("data:text/javascript,export%20%7B%7D", context);
    if (specifier.startsWith("@/")) {
      return nextResolve(new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href, context);
    }
    if (context.parentURL?.endsWith(".ts") && specifier.startsWith(".") && !/\.\w+$/.test(specifier)) {
      return nextResolve(specifier + ".ts", context);
    }
    return nextResolve(specifier, context);
  },
});
const { GET: start } = await import("../src/app/api/v1/auth/google/start/route.ts");
const { GET: callback } = await import("../src/app/api/v1/auth/google/callback/route.ts");
const { POST: login } = await import("../src/app/api/v1/auth/login/route.ts");
const { POST: resetPassword } = await import("../src/app/api/v1/auth/password/reset/route.ts");
const { emailPasswordResetIfActive } = await import("../src/modules/auth/services/password-recovery.ts");
const { PUT: reuseInvitationLink } = await import("../src/app/api/v1/weddings/[weddingId]/invitations/[invitationId]/share-link/route.ts");
const { createGoogleLink, googleLinkCookie, readGoogleLink } = await import("../src/modules/auth/services/google-account-link.ts");
const { AccountModel } = await import("../src/server/db/models/account.ts");
const { AuthRateLimitModel } = await import("../src/server/db/models/auth-rate-limit.ts");
const { SessionModel } = await import("../src/server/db/models/session.ts");
const { PasswordResetTokenModel } = await import("../src/server/db/models/password-reset-token.ts");
const { WeddingMemberModel } = await import("../src/server/db/models/wedding-member.ts");
const { GuestInvitationModel } = await import("../src/server/db/models/guest-invitation.ts");
const { getAuthenticatedAccountFromToken } = await import("../src/server/auth/session.ts");
const { POST: register } = await import("../src/app/api/v1/auth/register/route.ts");
const { POST: forgot } = await import("../src/app/api/v1/auth/password/forgot/route.ts");
const { GET: health } = await import("../src/app/api/v1/health/route.ts");
const { errorResponse } = await import("../src/server/errors/api-error.ts");
const { POST: acceptInvitation } = await import("../src/app/api/v1/wedding-admin-invitations/[token]/accept/route.ts");
const { POST: declineInvitation } = await import("../src/app/api/v1/wedding-admin-invitations/[token]/decline/route.ts");
hooks.deregister();

const subject = "google-fixture";
const password = "isolated fixture password";
const passwordHash = await argon2.hash(password, { memoryCost: 4096 });
const id = "507f1f77bcf86cd799439011";
const thirdPartyEmail = "owner@example.test";
const state = "s".repeat(43);
const verifier = "v".repeat(43);
const cookies = (values) => Object.entries(values).map(([key, value]) => `${key}=${value}`).join("; ");

function fixture(t, { email = thirdPartyEmail, hd, accountSubject, verified = true, mailboxProven = true, status = "ACTIVE", matchWrite = true } = {}) {
  const account = { _id: id, id, email, accountStatus: status, passwordHash, googleSubject: accountSubject, emailVerifiedFor: mailboxProven ? email : undefined };
  globalThis.mongooseCache.connection = mongoose;
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url === "https://oauth2.googleapis.com/token") return Response.json({ access_token: "fake-access-token", token_type: "Bearer" });
    assert.equal(url, "https://openidconnect.googleapis.com/v1/userinfo");
    return Response.json({ sub: subject, email, email_verified: verified, ...(hd ? { hd } : {}) });
  });
  t.mock.method(AccountModel, "findOne", (filter) => ({
    select: async () => filter.googleSubject ? (accountSubject === filter.googleSubject ? account : null) : account,
  }));
  const create = t.mock.method(AccountModel, "create", async () => account);
  const writes = t.mock.method(AccountModel, "findOneAndUpdate", () => ({
    select: async () => matchWrite ? { authVersion: 1 } : null,
  }));
  t.mock.method(AuthRateLimitModel, "updateOne", async () => ({}));
  t.mock.method(AuthRateLimitModel, "findOneAndUpdate", async () => ({ attempts: 1 }));
  const sessions = t.mock.method(SessionModel, "create", async () => ({}));
  return { create, writes, sessions };
}

function oauthCallback({ returnedState = state, returnTo = invitation } = {}) {
  const url = new URL(callbackPath, origin);
  url.searchParams.set("code", "test-code");
  url.searchParams.set("state", returnedState);
  return callback(new NextRequest(url, { headers: { cookie: cookies({
    mmm_google_state: state, mmm_google_verifier: verifier, mmm_google_return: returnTo, mmm_session: "existing-session",
  }) } }));
}

const pendingCookie = (response) => response.cookies.get(googleLinkCookie)?.value;
const redirectTarget = (response) => new URL(response.headers.get("location"));
function passwordLogin(cookie, options = {}) {
  return login(new NextRequest(`${origin}/api/v1/auth/login`, {
    method: "POST",
    headers: { origin, "content-type": "application/json", cookie: cookies({ [googleLinkCookie]: cookie ?? "" }) },
    body: JSON.stringify({ identifier: thirdPartyEmail, password, linkGoogle: true, ...options }),
  }));
}

test("OAuth start preserves the invitation path and starts with fresh PKCE and link cookies", async () => {
  const response = await start(new NextRequest(`${origin}/api/v1/auth/google/start?return_to=${encodeURIComponent(invitation)}`));
  const target = redirectTarget(response);
  assert.equal(target.searchParams.get("redirect_uri"), origin + callbackPath);
  assert.equal(target.searchParams.get("code_challenge_method"), "S256");
  assert.match(target.searchParams.get("state"), /^[A-Za-z0-9_-]{43}$/);
  assert.equal(response.cookies.get("mmm_google_return").value, invitation);
  assert.equal(response.cookies.get(googleLinkCookie).maxAge, 0);
});

test("third-party email collision requires the existing password and preserves the invitation", async (t) => {
  const { create, writes, sessions } = fixture(t);
  const response = await oauthCallback();
  const target = redirectTarget(response);
  assert.equal(target.pathname, "/login");
  assert.equal(target.searchParams.get("google_link"), "1");
  assert.equal(target.searchParams.get("return_to"), invitation);
  assert.equal(response.cookies.get(googleLinkCookie).httpOnly, true);
  assert.equal(response.cookies.get(googleLinkCookie).maxAge, 300);
  assert.equal(response.cookies.has("mmm_session"), false);
  assert.equal(create.mock.callCount(), 0);
  assert.equal(writes.mock.callCount(), 0);
  assert.equal(sessions.mock.callCount(), 0);
  assert.equal((await passwordLogin(pendingCookie(response), { password: "wrong password" })).status, 401);
  assert.equal(writes.mock.callCount(), 0);
  assert.equal(sessions.mock.callCount(), 0);

  const signedIn = await passwordLogin(pendingCookie(response));
  assert.equal(signedIn.status, 200);
  assert.equal((await signedIn.json()).data.returnTo, invitation);
  assert.equal(signedIn.cookies.get(googleLinkCookie).maxAge, 0);
  assert(signedIn.cookies.has("mmm_session"));
  assert.equal(sessions.mock.calls[0].arguments[0].accountId, id);
  assert.deepEqual(writes.mock.calls[0].arguments[0], {
    _id: id, email: thirdPartyEmail, accountStatus: "ACTIVE", googleSubject: null, emailVerifiedFor: thirdPartyEmail, passwordHash,
  });
  assert.deepEqual(writes.mock.calls[0].arguments[1].$inc, { authVersion: 1 });
  assert.equal(sessions.mock.calls[0].arguments[0].authVersion, 1);
});

test("a different account cannot use a valid linking challenge", async (t) => {
  const { writes, sessions } = fixture(t);
  const challenge = createGoogleLink({ accountId: "507f1f77bcf86cd799439012", email: thirdPartyEmail, subject, returnTo: "" }, clientSecret);
  assert.equal((await passwordLogin(challenge)).status, 409);
  assert.equal(writes.mock.callCount(), 0);
  assert.equal(sessions.mock.callCount(), 0);
});

test("a concurrent account change prevents linking and session creation", async (t) => {
  const { writes, sessions } = fixture(t, { matchWrite: false });
  const response = await oauthCallback();
  assert.equal((await passwordLogin(pendingCookie(response))).status, 409);
  assert.equal(writes.mock.callCount(), 1);
  assert.equal(sessions.mock.callCount(), 0);
});

test("expired and modified linking cookies cannot authorize a link", async (t) => {
  const { writes } = fixture(t);
  const challenge = pendingCookie(await oauthCallback());
  assert(readGoogleLink(challenge));
  const modified = (challenge[0] === "a" ? "b" : "a") + challenge.slice(1);
  assert.equal((await passwordLogin(modified)).status, 400);
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 301_000 });
  assert.equal((await passwordLogin(challenge)).status, 400);
  assert.equal(writes.mock.callCount(), 0);
});

test("ordinary password sign-in never links a pending Google account", async (t) => {
  const { writes, sessions } = fixture(t);
  const response = await passwordLogin(pendingCookie(await oauthCallback()), { linkGoogle: undefined });
  assert.equal(response.status, 200);
  assert.equal(response.cookies.get(googleLinkCookie).maxAge, 0);
  assert.equal(writes.mock.callCount(), 0);
  assert.equal(sessions.mock.callCount(), 1);
});

for (const [label, profile] of [
  ["Gmail", { email: "owner@gmail.com" }],
  ["Google Workspace", { hd: "example.test" }],
]) {
  test(`${label} must prove the existing password before linking`, async (t) => {
    const { writes, sessions } = fixture(t, profile);
    const response = await oauthCallback();
    assert.equal(redirectTarget(response).searchParams.get("google_link"), "1");
    assert.equal(writes.mock.callCount(), 0);
    assert.equal(sessions.mock.callCount(), 0);
  });
}

test("a verified Google profile cannot merge an existing unverified signup", async (t) => {
  for (const profile of [{ email: "owner@gmail.com" }, { hd: "example.test" }, {}]) {
    await t.test(JSON.stringify(profile), async (subtest) => {
      const { writes, sessions } = fixture(subtest, { ...profile, mailboxProven: false });
      const response = await oauthCallback();
      assert.equal(redirectTarget(response).pathname, "/login");
      assert.match(redirectTarget(response).searchParams.get("auth_error"), /resetting its password/);
      assert.equal(redirectTarget(response).searchParams.get("return_to"), invitation);
      assert.equal(response.cookies.has("mmm_session"), false);
      assert.equal(writes.mock.callCount(), 0);
      assert.equal(sessions.mock.callCount(), 0);
    });
  }
});

test("legacy linked passwords and sessions fail closed, and a stale session version cannot authenticate", async (t) => {
  const { sessions } = fixture(t, { accountSubject: subject, email: "owner@gmail.com" });
  assert.equal((await passwordLogin(undefined, { linkGoogle: undefined })).status, 401);
  assert.equal(sessions.mock.callCount(), 0);
  assert.equal(redirectTarget(await oauthCallback()).pathname, invitation);
  assert.equal(sessions.mock.calls[0].arguments[0].authVersion, 0);
  let sessionVersion;
  let accountVersion;
  t.mock.method(SessionModel, "findOne", () => ({ lean: async () => ({ accountId: id, authVersion: sessionVersion }) }));
  AccountModel.findOne.mock.mockImplementation(() => ({
    select: () => ({ lean: async () => ({ _id: id, googleSubject: subject, authVersion: accountVersion }) }),
  }));
  await assert.rejects(getAuthenticatedAccountFromToken("legacy-session"), { status: 401 });
  sessionVersion = 0;
  assert.equal((await getAuthenticatedAccountFromToken("fresh-google-session"))._id, id);
  accountVersion = 1;
  await assert.rejects(getAuthenticatedAccountFromToken("stale-session-created-after-reset"), { status: 401 });
});

test("a legacy non-authoritative Google link with an unproven password requires mailbox recovery", async (t) => {
  const { sessions } = fixture(t, { accountSubject: subject });
  const response = await oauthCallback();
  assert.match(redirectTarget(response).searchParams.get("auth_error"), /resetting its password/);
  assert.equal(sessions.mock.callCount(), 0);
});

function authRequest(route, body, ip = "192.0.2.1", extraHeaders = {}) {
  return new NextRequest(`${origin}/api/v1/auth/${route}`, {
    method: "POST", headers: { origin, "content-type": "application/json", "x-vercel-forwarded-for": ip, ...extraHeaders },
    body: JSON.stringify(body),
  });
}

function throttle(bucket, attempts) {
  const bucketHash = createHash("sha256").update(bucket).digest("hex");
  AuthRateLimitModel.findOneAndUpdate.mock.mockImplementation(async ({ key }) => ({ attempts: key === bucketHash ? attempts : 1 }));
}

test("login shares an account limit across email, phone and networks, and an IP limit across accounts", async (t) => {
  fixture(t);
  throttle(`login:identifier:account:${id}`, 11);
  assert.equal((await login(authRequest("login", { identifier: thirdPartyEmail, password }))).status, 429);
  assert.equal((await login(authRequest("login", { identifier: "+912222222222", password }, "192.0.2.2"))).status, 429);

  throttle("login:ip:192.0.2.1", 41);
  AccountModel.findOne.mock.mockImplementation(() => { throw Error("IP rejection must happen before account lookup"); });
  assert.equal((await login(authRequest("login", { identifier: "another@example.test", password }, "192.0.2.1", {
    "x-forwarded-for": "192.0.2.2",
  }))).status, 429);
});

test("signup and password reset email independently limit the IP and normalized destination", async (t) => {
  fixture(t);
  const signup = { email: thirdPartyEmail.toUpperCase(), phoneNumber: "+912222222222", fullName: "Fixture Guest", password, confirmPassword: password };
  for (const [action, route, handler, body] of [
    ["register", "register", register, signup],
    ["password-reset-request", "password/forgot", forgot, { identifier: signup.email }],
  ]) {
    throttle(`${action}:identifier:${thirdPartyEmail}`, 6);
    assert.equal((await handler(authRequest(route, body, "192.0.2.2"))).status, 429);
    throttle(`${action}:ip:192.0.2.1`, 21);
    assert.equal((await handler(authRequest(route, { ...body, email: "other@example.test", identifier: "other@example.test" }))).status, 429);
  }
  throttle(`register:identifier:${signup.phoneNumber}`, 6);
  assert.equal((await register(authRequest("register", { ...signup, email: undefined }))).status, 429);
});

test("password reset completion limits an account across reset tokens and rejects IP abuse before token lookup", async (t) => {
  fixture(t);
  const find = t.mock.method(PasswordResetTokenModel, "findOne", () => ({ select: () => ({ lean: async () => ({ accountId: id, email: thirdPartyEmail }) }) }));
  const run = (token, ip) => resetPassword(authRequest("password/reset", { token, password, confirmPassword: password }, ip));
  throttle(`password-reset:identifier:${id}`, 6);
  assert.equal((await run("a".repeat(43), "192.0.2.1")).status, 429);
  assert.equal((await run("b".repeat(43), "192.0.2.2")).status, 429);
  assert.notEqual(find.mock.calls[0].arguments[0].tokenHash, find.mock.calls[1].arguments[0].tokenHash);
  throttle("password-reset:ip:192.0.2.1", 26);
  assert.equal((await run("c".repeat(43), "192.0.2.1")).status, 429);
  assert.equal(find.mock.callCount(), 2);
});

test("health checks ping even a warm connection and report a failed ping as unavailable", async (t) => {
  const db = { command: async () => ({ ok: 1 }) };
  globalThis.mongooseCache.connection = { connection: { db } };
  t.after(() => { globalThis.mongooseCache.connection = mongoose; });
  const ping = t.mock.method(db, "command", async () => ({ ok: 1 }));
  const healthy = await health();
  assert.equal(healthy.status, 200);
  assert.equal(healthy.headers.get("Cache-Control"), "no-store");
  assert.deepEqual(ping.mock.calls[0].arguments, [{ ping: 1 }, { timeoutMS: 5_000 }]);
  ping.mock.mockImplementation(async () => { throw Error("connection dropped"); });
  const degraded = await health();
  assert.equal(degraded.status, 503);
  assert.equal((await degraded.json()).data.database.status, "unavailable");
  assert.equal(ping.mock.callCount(), 2);
});

test("unexpected API errors never log raw error messages, names or properties", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const sensitive = Object.assign(new Error("driver reported fixture-credential"), { name: "fixture-token", email: thirdPartyEmail });
  const response = errorResponse(sensitive);
  assert.equal(response.status, 500);
  assert.equal((await response.json()).message, "An unexpected error occurred.");
  assert.deepEqual(log.mock.calls[0].arguments, ["Unhandled API error", { type: "Error" }]);
});

test("workspace invitation actions require verified ownership of the account email", async (t) => {
  fixture(t);
  t.mock.method(SessionModel, "findOne", () => ({ lean: async () => ({ accountId: id }) }));
  AccountModel.findOne.mock.mockImplementation(() => ({
    select: () => ({ lean: async () => ({ _id: id, email: thirdPartyEmail, phoneNumber: "+912222222222" }) }),
  }));
  for (const action of [acceptInvitation, declineInvitation]) {
    const response = await action(new NextRequest(origin, { method: "POST", headers: { origin, cookie: "mmm_session=fixture" } }),
      { params: Promise.resolve({ token: "a".repeat(43) }) });
    assert.equal(response.status, 403);
    assert.equal((await response.json()).code, "EMAIL_NOT_VERIFIED");
  }
});

test("a new Google signup still creates an account without a phone for profile completion", async (t) => {
  const { create, writes, sessions } = fixture(t);
  AccountModel.findOne.mock.mockImplementation(() => ({ select: async () => null }));
  const response = await oauthCallback({ returnTo: "https://other.example.test/" });
  assert.equal(redirectTarget(response).pathname, "/dashboard");
  assert.equal(create.mock.callCount(), 1);
  assert.equal(create.mock.calls[0].arguments[0].phoneNumber, undefined);
  assert.equal(create.mock.calls[0].arguments[0].emailVerifiedFor, undefined);
  assert.equal(writes.mock.callCount(), 0);
  assert.equal(sessions.mock.callCount(), 1);
});

test("a returning Google identity verifies only the same authoritative address saved on the account", async (t) => {
  const email = "owner@gmail.com";
  fixture(t, { email, accountSubject: subject, mailboxProven: false });
  const verify = t.mock.method(AccountModel, "updateOne", async () => ({}));
  assert.equal(redirectTarget(await oauthCallback()).pathname, invitation);
  assert.deepEqual(verify.mock.calls[0].arguments, [
    { _id: id, accountStatus: "ACTIVE", googleSubject: subject, email }, { $set: { emailVerifiedFor: email } },
  ]);

  AccountModel.findOne.mock.mockImplementation(() => ({
    select: async () => ({ _id: id, accountStatus: "ACTIVE", email: thirdPartyEmail }),
  }));
  assert.equal(redirectTarget(await oauthCallback()).pathname, invitation);
  assert.equal(verify.mock.callCount(), 1);
});

test("unverified, suspended, mismatched, and invalid-state callbacks never link or sign in", async (t) => {
  for (const [profile, badState] of [
    [{ verified: false }, false], [{ status: "SUSPENDED" }, false],
    [{ accountSubject: "different-subject" }, false], [{}, true],
  ]) {
    await t.test(JSON.stringify(profile) + badState, async (subtest) => {
      const { writes, sessions } = fixture(subtest, profile);
      const response = await oauthCallback(badState ? { returnedState: "x".repeat(43) } : {});
      assert.equal(redirectTarget(response).pathname, "/login");
      assert.equal(redirectTarget(response).searchParams.get("return_to"), invitation);
      assert.equal(response.cookies.has("mmm_session"), false);
      assert.equal(writes.mock.callCount(), 0);
      assert.equal(sessions.mock.callCount(), 0);
    });
  }
});

test("the reset email and successful password reset preserve only a workspace invitation path", async (t) => {
  fixture(t);
  const pending = readGoogleLink(pendingCookie(await oauthCallback()));
  assert.equal(pending.returnTo, invitation);
  let resetLink;
  globalThis.fetch.mock.mockImplementation(async (_url, request) => {
    const { html } = JSON.parse(request.body);
    resetLink = new URL(/href="([^"]+)"/.exec(html)[1]);
    return Response.json({ id: "fixture-email" });
  });
  AccountModel.findOne.mock.mockImplementation(() => ({ select: () => ({ lean: async () => ({ _id: id }) }) }));
  const created = t.mock.method(PasswordResetTokenModel, "create", async () => ({}));
  let resetAddress = thirdPartyEmail;
  t.mock.method(PasswordResetTokenModel, "findOne", () => ({ select: () => ({ lean: async () => ({ accountId: id, email: resetAddress }) }) }));
  t.mock.method(PasswordResetTokenModel, "findOneAndUpdate", async () => ({ accountId: id, email: resetAddress }));
  t.mock.method(PasswordResetTokenModel, "updateMany", async () => ({}));
  const revoke = t.mock.method(SessionModel, "deleteMany", async () => ({}));
  const detach = t.mock.method(AccountModel, "updateOne", async () => ({}));
  t.mock.method(mongoose, "startSession", async () => ({ withTransaction: (operation) => operation(), endSession: async () => {} }));
  let previousAccount = { _id: id, authVersion: 2, googleSubject: subject, passwordHash };
  AccountModel.findOneAndUpdate.mock.mockImplementation(() => ({ select: () => ({ lean: async () => previousAccount }) }));
  for (const [destination, expected] of [[invitation, invitation], ["//other.example.test", ""]]) {
    await emailPasswordResetIfActive(thirdPartyEmail, destination);
    assert.equal(resetLink.searchParams.get("return_to") ?? "", expected);
    const token = resetLink.pathname.split("/").at(-1);
    const response = await resetPassword(new NextRequest(origin + "/api/v1/auth/password/reset", {
      method: "POST", headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({ token, password, confirmPassword: password, returnTo: destination }),
    }));
    assert.equal(response.status, 200);
    assert.equal((await response.json()).data.returnTo, expected);
    assert(response.cookies.has("mmm_session"));
    const [filter, update] = AccountModel.findOneAndUpdate.mock.calls.at(-1).arguments;
    assert.equal(filter.email, resetAddress);
    assert.equal(update.$set.emailVerifiedFor, resetAddress);
    assert.equal(update.$set.passwordEmailVerifiedFor, resetAddress);
    assert.deepEqual(update.$inc, { authVersion: 1 });
    assert.deepEqual(detach.mock.calls.at(-1).arguments[1], { $unset: { googleSubject: "" } });
    assert.equal(revoke.mock.calls.at(-1).arguments[0].accountId, id);
    assert.equal(created.mock.calls.at(-1).arguments[0].email, thirdPartyEmail);
  }
  previousAccount = { _id: id, authVersion: 2, googleSubject: subject, emailVerifiedFor: thirdPartyEmail };
  const googleOnly = await resetPassword(authRequest("password/reset", { token: "a".repeat(43), password, confirmPassword: password }));
  assert.equal(googleOnly.status, 200);
  assert.equal(detach.mock.callCount(), 2);
  resetAddress = undefined;
  const unbound = await resetPassword(new NextRequest(origin + "/api/v1/auth/password/reset", {
    method: "POST", headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ token: "a".repeat(43), password, confirmPassword: password }),
  }));
  assert.equal(unbound.status, 400);
});

test("an Admin can reuse the exact active invitation URL without writing or rotating it", async (t) => {
  fixture(t);
  const token = "a".repeat(43);
  const invitationId = "507f1f77bcf86cd799439012";
  const weddingId = "507f1f77bcf86cd799439013";
  const route = origin + "/api/v1/weddings/" + weddingId + "/invitations/" + invitationId + "/share-link";
  const params = { params: Promise.resolve({ weddingId, invitationId }) };
  const request = (value) => new NextRequest(route, {
    method: "PUT", headers: { origin, "content-type": "application/json", cookie: "mmm_session=fixture" },
    body: JSON.stringify({ token: value }),
  });
  t.mock.method(SessionModel, "findOne", () => ({ lean: async () => ({ accountId: id }) }));
  AccountModel.findOne.mock.mockImplementation(() => ({ select: () => ({ lean: async () => ({ _id: id }) }) }));
  let admin = true;
  let active = true;
  t.mock.method(WeddingMemberModel, "findOne", () => ({ lean: async () => admin ? {} : null }));
  const expectedHash = createHash("sha256").update(token).digest("hex");
  const lookup = t.mock.method(GuestInvitationModel, "exists", async (query) => active && query.tokenHash === expectedHash ? {} : null);
  const writes = t.mock.method(GuestInvitationModel, "updateOne", () => { throw Error("Link reuse must be read-only"); });

  const response = await reuseInvitationLink(request(token), params);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  assert.equal((await response.json()).data.shareUrl, origin + "/wedding-invitation/" + token);
  const [query] = lookup.mock.calls[0].arguments;
  assert.deepEqual({ ...query, expiresAt: Boolean(query.expiresAt.$gt) }, {
    _id: invitationId, weddingId, status: { $in: ["APPROVED", "SENT"] }, expiresAt: true, tokenHash: expectedHash,
  });
  assert.equal((await reuseInvitationLink(request("b".repeat(43)), params)).status, 404);
  active = false;
  assert.equal((await reuseInvitationLink(request(token), params)).status, 404);
  admin = false;
  assert.equal((await reuseInvitationLink(request(token), params)).status, 404);
  assert.equal(lookup.mock.callCount(), 3);
  assert.equal(writes.mock.callCount(), 0);
});
