import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { WeddingEventModel } from "../src/server/db/models/wedding-event.ts";

test("a draft ceremony persists with optional details blank", () => {
  const event = new WeddingEventModel({
    weddingId: new mongoose.Types.ObjectId(),
    eventKey: "qa-event",
    draftData: {
      id: "qa-event", title: "Reception", date: "2028-05-10", startTime: "12:00",
      dateLabel: "", ceremony: "", venue: "", address: "", description: "", attire: "", note: "",
    },
  });
  assert.equal(event.validateSync(), undefined);
  event.set("draftData.title", "");
  assert.ok(event.validateSync()?.errors["draftData.title"]);
});

test("the event model keeps the livestream URL in both draft and published data", () => {
  const details = { id: "qa-event", title: "Reception", date: "2028-05-10", startTime: "12:00" };
  const publishedUrl = "https://www.youtube.com/watch?v=AbC_123-xYz";
  const draftUrl = "https://www.youtube.com/watch?v=DeF_456-zXy";
  const event = new WeddingEventModel({
    weddingId: new mongoose.Types.ObjectId(),
    eventKey: details.id,
    draftData: { ...details, youtubeLivestreamUrl: draftUrl },
    publishedData: { ...details, youtubeLivestreamUrl: publishedUrl },
  });
  assert.equal(event.validateSync(), undefined);
  assert.equal(event.toObject().draftData.youtubeLivestreamUrl, draftUrl);
  assert.equal(event.toObject().publishedData.youtubeLivestreamUrl, publishedUrl);
});
