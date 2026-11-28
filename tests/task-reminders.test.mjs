import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import mongoose from "mongoose";
import { NextRequest } from "next/server.js";

const origin = "https://wedding.example.test";
const secret = "task-cron-fixture-secret";
process.env.CRON_SECRET = secret;
process.env.NEXT_PUBLIC_APP_URL = origin;
process.env.MONGODB_URI = "mongodb://127.0.0.1/unused-test-database";
process.env.RESEND_API_KEY = "fixture-resend-key";
process.env.RESEND_FROM_EMAIL = "wedding@example.test";

const mongooseShim = "data:text/javascript," + encodeURIComponent(`
  import mongoose from ${JSON.stringify(import.meta.resolve("mongoose"))};
  export default mongoose;
  export const { models, model, Schema, Types } = mongoose;
`);
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "mongoose") return nextResolve(mongooseShim, context);
    if (specifier === "next/server") return nextResolve("next/server.js", context);
    if (specifier === "server-only") return nextResolve("data:text/javascript,export%20%7B%7D", context);
    if (specifier.startsWith("@/")) return nextResolve(new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href, context);
    if (context.parentURL?.endsWith(".ts") && specifier.startsWith(".") && !/\.\w+$/.test(specifier)) return nextResolve(specifier + ".ts", context);
    return nextResolve(specifier, context);
  },
});
const { GET: cron } = await import("../src/app/api/v1/jobs/task-reminders/route.ts");
const { PATCH: savePreference } = await import("../src/app/api/v1/weddings/[weddingId]/tasks/route.ts");
const { sendUpcomingTaskReminders } = await import("../src/modules/tasks/services/task-reminders.ts");
const { WeddingModel } = await import("../src/server/db/models/wedding.ts");
const { WeddingMemberModel } = await import("../src/server/db/models/wedding-member.ts");
const { WeddingTaskModel } = await import("../src/server/db/models/wedding-task.ts");
const { AccountModel } = await import("../src/server/db/models/account.ts");
const { SessionModel } = await import("../src/server/db/models/session.ts");
hooks.deregister();

const weddingId = "507f1f77bcf86cd799439011";
const plannerId = "507f1f77bcf86cd799439012";
const now = new Date("2032-01-31T19:00:00Z");
const today = "2032-02-01", tomorrow = "2032-02-02";
const checklistUrl = origin + "/dashboard#tasks";
const cursor = (items) => ({ select: () => ({ lean: () => ({ cursor: () => items }) }) });
const queryResult = (items) => ({ select: () => ({ lean: async () => items }) });

test("paused cron rejects unauthorized calls and never queries weddings", async (t) => {
  const query = t.mock.method(WeddingModel, "find", () => cursor([]));
  globalThis.mongooseCache.connection = mongoose;
  const request = (authorization) => new Request(origin + "/api/v1/jobs/task-reminders", {
    headers: authorization ? { authorization } : {},
  });
  assert.equal((await cron(request())).status, 401);
  assert.equal((await cron(request("Bearer wrong"))).status, 401);
  assert.equal(query.mock.callCount(), 0);
  const paused = await cron(request("Bearer " + secret));
  assert.equal(paused.status, 200);
  assert.equal((await paused.json()).message, "Task reminders are paused.");
  assert.equal(query.mock.callCount(), 0);
});

test("reminders respect India dates, current planner preferences, and atomic per-task deduplication", async (t) => {
  globalThis.mongooseCache.connection = mongoose;
  t.mock.method(WeddingModel, "find", () => cursor([{ _id: weddingId, ownerAccountId: "owner", weddingTitle: "QA & Friends" }]));
  t.mock.method(WeddingMemberModel, "find", (filter) => {
    assert.deepEqual(filter, { weddingId, membershipStatus: "ACTIVE", role: { $in: ["ADMIN", "MANAGER"] } });
    return queryResult([
      { accountId: "owner", taskReminderEmails: true },
      { accountId: "manager", taskReminderEmails: true },
      { accountId: "opt-out", taskReminderEmails: false },
      { accountId: "no-email", taskReminderEmails: false },
      { accountId: "unverified", taskReminderEmails: true },
    ]);
  });
  t.mock.method(AccountModel, "find", (filter) => {
    assert.equal(filter.accountStatus, "ACTIVE");
    return queryResult([
      { _id: "owner", email: "owner@example.test" },
      { _id: "manager", email: "manager@example.test" },
      { _id: "opt-out", email: "opt-out@example.test" },
      { _id: "unverified", email: "unverified@example.test" },
    ]);
  });
  t.mock.method(WeddingMemberModel, "exists", async (filter) => {
    assert.equal(filter.weddingId, weddingId);
    assert.equal(filter.taskReminderEmails, true);
    return ["owner", "manager", "unverified"].includes(filter.accountId) ? {} : null;
  });
  t.mock.method(AccountModel, "exists", async (filter) => {
    assert.equal(filter.accountStatus, "ACTIVE");
    assert.equal(filter.email, filter.emailVerifiedFor);
    return ["owner", "manager"].includes(filter._id) ? {} : null;
  });
  const task = (_id, dueDate, createdByAccountId, status = "PENDING") =>
    ({ _id, dueDate, createdByAccountId, status, name: _id, assignee: "<Guest> guest@example.test" });
  const tasks = [
    task("manager task", today, "manager"), task("legacy task", tomorrow), task("no email", today, "no-email"),
    { ...task("identical task", today, "manager"), name: "manager task" }, task("unverified task", today, "unverified"),
    task("opt-out task", today, "opt-out"), task("completed", today, "manager", "COMPLETED"),
    task("too far", "2032-02-03", "manager"), task("undated", null, "manager"),
  ];
  t.mock.method(WeddingTaskModel, "find", (filter) => {
    assert.deepEqual(filter, { weddingId, status: "PENDING", dueDate: { $in: [today, tomorrow] } });
    return cursor(tasks.filter((item) => item.status === filter.status && filter.dueDate.$in.includes(item.dueDate)));
  });
  const claims = new Set();
  t.mock.method(WeddingTaskModel, "updateOne", async (filter, update) => {
    assert.equal(filter.weddingId, weddingId);
    if (update.$pull) return { modifiedCount: Number(claims.delete(filter._id + update.$pull.reminderAttemptedDates)) };
    assert.equal(filter.status, "PENDING");
    assert.equal(filter.reminderAttemptedDates.$ne, update.$addToSet.reminderAttemptedDates);
    const key = filter._id + filter.dueDate;
    if (claims.has(key)) return { modifiedCount: 0 };
    claims.add(key);
    return { modifiedCount: 1 };
  });
  const emails = [];
  const attempts = new Map();
  t.mock.method(globalThis, "fetch", async (_url, request) => {
    const email = JSON.parse(request.body);
    const key = request.headers["Idempotency-Key"];
    emails.push({ ...email, key });
    const attempted = attempts.get(key) ?? 0;
    attempts.set(key, attempted + 1);
    if (email.text.startsWith("retry later") && attempted === 0) return Response.json({}, { status: 429, headers: { "Retry-After": "10" } });
    if (email.text.startsWith("uncertain delivery")) {
      if (attempted === 0) throw Error("connection lost");
      return Response.json({}, { status: 429, headers: { "Retry-After": "10" } });
    }
    return Response.json({ id: "fixture" });
  });
  const results = await Promise.all([sendUpcomingTaskReminders(checklistUrl, now), sendUpcomingTaskReminders(checklistUrl, now)]);
  assert.equal(results.reduce((total, result) => total + result.sent, 0), 4);
  assert.equal(results.reduce((total, result) => total + result.failed, 0), 0);
  assert.deepEqual(emails.map((email) => email.to[0]).sort(), ["manager@example.test", "manager@example.test", "owner@example.test", "owner@example.test"]);
  const identicalEmails = emails.filter((email) => email.text.startsWith("manager task"));
  assert.equal(identicalEmails[0].text, identicalEmails[1].text);
  assert.notEqual(identicalEmails[0].key, identicalEmails[1].key);
  assert(emails.every((email) => email.html.includes("&lt;Guest&gt;") && email.text.includes(checklistUrl)));
  assert.deepEqual(await sendUpcomingTaskReminders(checklistUrl, now), { sent: 0, failed: 0 });
  assert.equal(emails.length, 4);

  tasks.push(task("retry later", tomorrow, "manager"), task("uncertain delivery", tomorrow, "manager"));
  assert.deepEqual(await sendUpcomingTaskReminders(checklistUrl, now), { sent: 0, failed: 2 });
  assert.deepEqual(await sendUpcomingTaskReminders(checklistUrl, now), { sent: 1, failed: 0 });
  assert.equal(attempts.get(`task-reminder/retry later/${tomorrow}`), 2);
  assert.equal(attempts.get(`task-reminder/uncertain delivery/${tomorrow}`), 2);
});

test("only verified planners can opt in and legacy unverified planners can still opt out", async (t) => {
  globalThis.mongooseCache.connection = mongoose;
  t.mock.method(SessionModel, "findOne", () => ({ lean: async () => ({ accountId: plannerId }) }));
  const email = "manager@example.test";
  let emailVerifiedFor;
  t.mock.method(AccountModel, "findOne", () => queryResult({ _id: plannerId, email, emailVerifiedFor }));
  let member = true;
  t.mock.method(WeddingMemberModel, "findOne", () => queryResult(member ? { role: "MANAGER" } : null));
  const write = t.mock.method(WeddingMemberModel, "updateOne", async (filter) => {
    assert.equal(filter.weddingId.toString(), weddingId);
    assert.equal(filter.accountId, plannerId);
    assert.equal(filter.membershipStatus, "ACTIVE");
    assert.equal(filter.role, "MANAGER");
    return { matchedCount: 1 };
  });
  const call = (enabled) => savePreference(new NextRequest(origin + "/api/v1/weddings/" + weddingId + "/tasks", {
    method: "PATCH", headers: { origin, "content-type": "application/json", cookie: "mmm_session=fixture" },
    body: JSON.stringify({ enabled }),
  }), { params: Promise.resolve({ weddingId }) });
  assert.equal((await call(true)).status, 422);
  emailVerifiedFor = email;
  assert.deepEqual((await (await call(true)).json()).data.reminders, { enabled: true, hasEmail: true, emailVerified: true });
  emailVerifiedFor = "old@example.test";
  assert.equal((await call(true)).status, 422);
  assert.deepEqual((await (await call(false)).json()).data.reminders, { enabled: false, hasEmail: true, emailVerified: false });
  assert.deepEqual(write.mock.calls.map((entry) => entry.arguments[1].$set.taskReminderEmails), [true, false]);
  member = false;
  assert.equal((await call(false)).status, 404);
  assert.equal(write.mock.callCount(), 2);
});
