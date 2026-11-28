import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import argon2 from "argon2";
import mongoose from "mongoose";
import { NextRequest } from "next/server.js";

const origin = "https://wedding.example.test";
process.env.MONGODB_URI = "mongodb://127.0.0.1/unused-test-database";
process.env.NEXT_PUBLIC_APP_URL = origin;

const mongooseShim = "data:text/javascript," + encodeURIComponent(`
  import mongoose from ${JSON.stringify(import.meta.resolve("mongoose"))};
  export default mongoose;
  export const { models, model, Schema } = mongoose;
`);
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "mongoose") return nextResolve(mongooseShim, context);
    if (specifier === "next/server") return nextResolve("next/server.js", context);
    if (specifier.startsWith("@/")) return nextResolve(new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href, context);
    if (context.parentURL?.endsWith(".ts") && specifier.startsWith(".") && !/\.\w+$/.test(specifier)) return nextResolve(specifier + ".ts", context);
    return nextResolve(specifier, context);
  },
});
const { POST: register } = await import("../src/app/api/v1/auth/register/route.ts");
const { POST: generate } = await import("../src/app/api/v1/auth/recovery-code/route.ts");
const { POST: reset } = await import("../src/app/api/v1/auth/password/reset/route.ts");
const { issueRecoveryCode, recoveryCodeSchema, hashRecoveryCode } = await import("../src/modules/auth/services/recovery-code.ts");
const { AccountModel } = await import("../src/server/db/models/account.ts");
const { SessionModel } = await import("../src/server/db/models/session.ts");
const { PasswordResetTokenModel } = await import("../src/server/db/models/password-reset-token.ts");
const { AuthRateLimitModel } = await import("../src/server/db/models/auth-rate-limit.ts");
hooks.deregister();

const id = "507f1f77bcf86cd799439011";
const phoneNumber = "+12125550177";
const password = "fixture only password";
const request = (path, body, headers = {}) => new NextRequest(origin + "/api/v1/auth/" + path, {
  method: "POST", headers: { origin, "content-type": "application/json", ...headers }, body: JSON.stringify(body),
});
const hashed = (code) => hashRecoveryCode(recoveryCodeSchema.parse(code));
const record = (value) => ({ select: () => ({ lean: async () => value }) });

function fixture(t) {
  globalThis.mongooseCache.connection = mongoose;
  t.mock.method(AuthRateLimitModel, "updateOne", async () => ({}));
  t.mock.method(AuthRateLimitModel, "findOneAndUpdate", async () => ({ attempts: 1 }));
  return t.mock.method(SessionModel, "create", async () => ({}));
}

test("phone-only registration returns the code once and persists only its hash", async (t) => {
  fixture(t);
  t.mock.method(AccountModel, "exists", async () => null);
  const write = t.mock.method(AccountModel, "create", async (input) => ({ ...input, id }));
  const details = { fullName: "QA Fixture", phoneNumber, password, confirmPassword: password };
  const response = await register(request("register", details));
  assert.equal(response.status, 201);
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  const { data } = await response.json();
  assert.match(data.recoveryCode, /^(?:[A-F0-9]{8}-){3}[A-F0-9]{8}$/);
  const [stored] = write.mock.calls[0].arguments;
  assert.equal(stored.recoveryCodeHash, hashed(data.recoveryCode));
  assert(!JSON.stringify(stored).includes(data.recoveryCode));
  assert(!JSON.stringify(data).includes(stored.recoveryCodeHash));

  const emailSignup = await register(request("register", { ...details, email: "fixture@example.test" }));
  assert.equal(emailSignup.status, 201);
  assert.equal((await emailSignup.json()).data.recoveryCode, undefined);
  assert.equal(write.mock.calls[1].arguments[0].recoveryCodeHash, undefined);
});

test("regeneration requires a same-origin session and correct current password and replaces the old hash", async (t) => {
  fixture(t);
  t.mock.method(SessionModel, "findOne", () => ({ lean: async () => ({ accountId: id }) }));
  const passwordHash = await argon2.hash(password, { memoryCost: 4096 });
  const old = issueRecoveryCode();
  let currentEmail;
  const read = t.mock.method(AccountModel, "findOne", () => record({ _id: id, phoneNumber, passwordHash, recoveryCodeHash: old.hash, email: currentEmail }));
  let changed = true;
  const writes = t.mock.method(AccountModel, "updateOne", async () => ({ matchedCount: Number(changed) }));
  const auth = { cookie: "mmm_session=fixture" };
  const run = (value, headers = auth) => generate(request("recovery-code", { password: value }, headers));
  assert.equal((await run(password, {})).status, 401);
  assert.equal((await run(password, { ...auth, origin: "https://other.example.test" })).status, 403);
  assert.equal((await run("wrong password")).status, 401);
  currentEmail = "fixture@example.test";
  assert.equal((await run(password)).status, 403);
  assert.equal(writes.mock.callCount(), 0);
  currentEmail = undefined;

  const response = await run(password);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  const { data } = await response.json();
  const [filter, update] = writes.mock.calls[0].arguments;
  assert.equal(filter.passwordHash, passwordHash);
  assert.equal(filter.recoveryCodeHash, old.hash);
  assert.equal(filter._id, id);
  assert.equal(update.$set.recoveryCodeHash, hashed(data.recoveryCode));
  assert.notEqual(update.$set.recoveryCodeHash, old.hash);
  assert.equal(read.mock.calls.at(-1).arguments[0]._id, id);
  changed = false;
  const stale = await run(password);
  assert.equal(stale.status, 409);
  assert.equal((await stale.json()).data, undefined);
});

test("parallel resets consume the recovery code once, issue a replacement and revoke old sessions", async (t) => {
  const sessions = fixture(t);
  const code = issueRecoveryCode();
  let currentHash = code.hash;
  let storedPasswordHash;
  const match = (filter) => filter.phoneNumber === phoneNumber && filter.recoveryCodeHash === currentHash;
  t.mock.method(AccountModel, "exists", async (filter) => match(filter) ? { _id: id } : null);
  const write = t.mock.method(AccountModel, "findOneAndUpdate", (filter, update, options) => {
    if (!match(filter)) return record(null);
    assert.deepEqual(filter.email, { $in: [null, ""] });
    assert.equal(filter.accountStatus, "ACTIVE");
    assert.equal(options.session, transaction);
    storedPasswordHash = update.$set.passwordHash;
    currentHash = update.$set.recoveryCodeHash;
    assert.deepEqual(update.$inc, { authVersion: 1 });
    return record({ _id: id, authVersion: 1 });
  });
  const revoke = t.mock.method(SessionModel, "deleteMany", async () => ({}));
  const revokeEmail = t.mock.method(PasswordResetTokenModel, "updateMany", async () => ({}));
  const transaction = { withTransaction: (action) => action(), endSession: async () => {} };
  t.mock.method(mongoose, "startSession", async () => transaction);
  const run = (recoveryCode) => reset(request("password/reset", {
    phoneNumber, recoveryCode, password, confirmPassword: password,
  }));
  const results = await Promise.all([run(code.code), run(code.code.toLowerCase().replaceAll("-", " "))]);
  assert.deepEqual(results.map((result) => result.status).sort(), [200, 400]);
  const success = results.find((result) => result.ok);
  const { data } = await success.json();
  assert.equal(hashed(data.recoveryCode), currentHash);
  assert.notEqual(currentHash, code.hash);
  assert(await argon2.verify(storedPasswordHash, password));
  assert.deepEqual(revoke.mock.calls[0].arguments, [{ accountId: id }, { session: transaction }]);
  assert.equal(revoke.mock.callCount(), 1);
  assert.equal(revokeEmail.mock.callCount(), 1);
  assert.equal(sessions.mock.callCount(), 1);
  assert(success.cookies.has("mmm_session"));
  assert.equal((await run(code.code)).status, 400);
  assert.equal(write.mock.callCount(), 2);
});

test("changing networks does not bypass the recovery attempt limit for a phone number", async (t) => {
  fixture(t);
  const callsByKey = new Map();
  AuthRateLimitModel.findOneAndUpdate.mock.mockImplementation(async ({ key }) => {
    const attempts = (callsByKey.get(key) ?? 0) + 1;
    callsByKey.set(key, attempts);
    return { attempts };
  });
  const lookup = t.mock.method(AccountModel, "exists", async () => null);
  for (let attempt = 1; attempt <= 6; attempt++) {
    const response = await reset(request("password/reset", {
      phoneNumber, recoveryCode: issueRecoveryCode().code, password, confirmPassword: password,
    }, { "x-forwarded-for": `192.0.2.${attempt}` }));
    assert.equal(response.status, attempt === 6 ? 429 : 400);
  }
  assert.equal(lookup.mock.callCount(), 5);
});
