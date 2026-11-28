import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import mongoose from "mongoose";
import { NextRequest } from "next/server.js";
import sharp from "sharp";

const origin = "https://wedding.example.test";
const weddingId = "507f1f77bcf86cd799439011";
const accountId = "507f1f77bcf86cd799439012";
process.env.MONGODB_URI = "mongodb://127.0.0.1/unused-test-database";

const mongooseShim = "data:text/javascript," + encodeURIComponent(`
  import mongoose from ${JSON.stringify(import.meta.resolve("mongoose"))};
  export default mongoose;
  export const { models, model, Schema, Types } = mongoose;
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
const { GET, PATCH, PUT, DELETE } = await import("../src/app/api/v1/weddings/[weddingId]/personalization/route.ts");
const { emptyPersonalization, maxPhotoUpload, maxStoredPhoto, readPersonalization } = await import("../src/modules/website/personalization.ts");
const { prepareWeddingPhoto } = await import("../src/modules/website/services/personalization-photo.ts");
const { AccountModel } = await import("../src/server/db/models/account.ts");
const { AuthRateLimitModel } = await import("../src/server/db/models/auth-rate-limit.ts");
const { SessionModel } = await import("../src/server/db/models/session.ts");
const { WeddingModel } = await import("../src/server/db/models/wedding.ts");
const { WeddingMemberModel } = await import("../src/server/db/models/wedding-member.ts");
const { WebsiteDraftModel } = await import("../src/server/db/models/website-draft.ts");
hooks.deregister();

const picture = await sharp({ create: { width: 80, height: 50, channels: 3, background: "pink" } }).png()
  .withMetadata({ exif: { IFD0: { Artist: "private fixture metadata" } } }).toBuffer();
const props = { params: Promise.resolve({ weddingId }) };
const url = origin + "/api/v1/weddings/" + weddingId + "/personalization";
const request = (method, { slot, body, type, headers = {} } = {}) => new NextRequest(url + (slot ? "?slot=" + slot : ""), {
  method, body, headers: { origin, cookie: "mmm_session=fixture", ...(type ? { "content-type": type } : {}), ...headers },
});

function fixture(t, role = "ADMIN") {
  globalThis.mongooseCache.connection = mongoose;
  const record = (value) => ({ lean: async () => value, select: () => ({ lean: async () => value }) });
  t.mock.method(SessionModel, "findOne", () => record({ accountId }));
  t.mock.method(AccountModel, "findOne", () => record({ _id: accountId }));
  t.mock.method(WeddingMemberModel, "findOne", (query) => {
    assert.equal(String(query.weddingId), weddingId);
    assert.equal(query.role, "ADMIN");
    return record(role === "ADMIN" ? { role } : null);
  });
  t.mock.method(WeddingModel, "exists", async () => ({ _id: weddingId }));
  t.mock.method(AuthRateLimitModel, "updateOne", async () => ({}));
  t.mock.method(AuthRateLimitModel, "findOneAndUpdate", async () => ({ attempts: 1 }));
  return t.mock.method(WebsiteDraftModel, "updateOne", async () => ({ matchedCount: 1 }));
}

test("legacy drafts have empty personalization and saving copy only changes the wedding draft fields", async (t) => {
  assert.deepEqual(readPersonalization(undefined), { fields: emptyPersonalization, photos: {} });
  const write = fixture(t);
  const fields = { ...emptyPersonalization, storyTitle: " A small beginning " };
  const response = await PATCH(request("PATCH", { type: "application/json", body: JSON.stringify({ fields, complete: true }) }), props);
  assert.equal(response.status, 200);
  const [query, update] = write.mock.calls[0].arguments;
  assert.equal(String(query.weddingId), weddingId);
  assert.equal(update.$set["personalization.fields"].storyTitle, "A small beginning");
  assert.deepEqual(Object.keys(update.$set).sort(), ["personalization.fields", "setupStatus", "updatedBy"]);
  assert.equal(update.$set.setupStatus, "COMPLETE");
});

test("older partial profiles preserve valid occupations, messages and individual photos", () => {
  const data = readPersonalization({
    fields: { brideOccupation: " Architect ", groomMessage: "Every day is brighter.", storyDescription: 42 },
    photos: { bride: "YWJj", groom: "not a stored photo" },
  });
  assert.deepEqual(data.fields, { ...emptyPersonalization, brideOccupation: "Architect", groomMessage: "Every day is brighter." });
  assert.deepEqual(data.photos, { bride: "YWJj" });
});

test("uploads and removals require same-origin Admin access and a real slot", async (t) => {
  const write = fixture(t, "MANAGER");
  const upload = { slot: "bride", type: "image/png", body: picture };
  assert.equal((await PUT(request("PUT", { ...upload, headers: { origin: "https://other.example.test" } }), props)).status, 403);
  assert.equal((await PUT(request("PUT", { ...upload, headers: { cookie: "" } }), props)).status, 401);
  assert.equal((await PUT(request("PUT", upload), props)).status, 404);
  assert.equal((await DELETE(request("DELETE", { slot: "bride" }), props)).status, 404);
  assert.equal((await GET(request("GET"), props)).status, 404);
  assert.equal(write.mock.callCount(), 0);
});

test("Builder photo reads expose only the authorized draft slots and are never cached", async (t) => {
  fixture(t);
  t.mock.method(WebsiteDraftModel, "findOne", (query) => {
    assert.equal(String(query.weddingId), weddingId);
    return { select: () => ({ lean: async () => ({ personalization: { photos: { couple: "YWJj" } } }) }) };
  });
  const response = await GET(request("GET"), props);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control"), /private, no-store/);
  assert.deepEqual((await response.json()).data, { photos: { couple: "YWJj" } });
});

test("editing the profile names only targets the draft names and rejects blanks", async (t) => {
  const write = fixture(t);
  const fields = { ...emptyPersonalization };
  const save = (names) => PATCH(request("PATCH", { type: "application/json", body: JSON.stringify({ fields, names }) }), props);
  assert.equal((await save({ bride: " ", groom: "Groom" })).status, 422);
  assert.equal(write.mock.callCount(), 0);
  assert.equal((await save({ bride: " Bride ", groom: "Groom" })).status, 200);
  assert.equal(write.mock.calls[0].arguments[1].$set["content.bride"], "Bride");
  assert.equal(write.mock.calls[0].arguments[1].$set["content.groom"], "Groom");
  assert.equal(write.mock.calls[0].arguments[1].$set.setupStatus, undefined);
});

test("only validated image bytes reach one fixed slot and metadata is stripped", async (t) => {
  const write = fixture(t);
  const upload = { slot: "couple", type: "image/png", body: picture };
  assert.equal((await PUT(request("PUT", { ...upload, slot: "prototype" }), props)).status, 422);
  assert.equal((await PUT(request("PUT", { ...upload, body: "<svg xmlns='http://www.w3.org/2000/svg'/>" }), props)).status, 415);
  assert.equal(write.mock.callCount(), 0);
  const result = await PUT(request("PUT", upload), props);
  assert.equal(result.status, 200);
  assert.match(result.headers.get("cache-control"), /no-store/);
  const { data: { photo } } = await result.json();
  const [query, mutation] = write.mock.calls[0].arguments;
  assert.equal(String(query.weddingId), weddingId);
  assert.equal(mutation.$set["personalization.photos.couple"], photo);
  const bytes = Buffer.from(photo, "base64");
  assert(bytes.length <= maxStoredPhoto);
  const { format, exif, width, height } = await sharp(bytes).metadata();
  assert.equal(format, "webp");
  assert.equal(exif, undefined);
  assert.deepEqual([width, height], [80, 50]);
  assert.equal((await DELETE(request("DELETE", { slot: "couple" }), props)).status, 200);
  assert.deepEqual(write.mock.calls[1].arguments[1].$unset, { "personalization.photos.couple": "" });
});

test("the photo reader enforces the byte limit without a Content-Length header", async () => {
  const stream = new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array(maxPhotoUpload + 1)); controller.close(); } });
  await assert.rejects(prepareWeddingPhoto(new Request(url, {
    method: "PUT", body: stream, duplex: "half", headers: { "content-type": "image/png" },
  })), { status: 413 });
});
