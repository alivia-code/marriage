import test from "node:test";
import assert from "node:assert/strict";
import { createEmptyWebsiteContent, getPublicWebsiteContent, websiteContentSchema } from "../src/modules/website/website-content.ts";
import { getWeddingMonogram } from "../src/modules/website/wedding-monogram.ts";

test("the monogram can be calculated outside the client component tree", () => {
  assert.equal(getWeddingMonogram({ bride: " Riya Sharma ", groom: "Aarav Kapoor" }), "RA");
  assert.equal(getWeddingMonogram({ bride: "", groom: "" }), "♥");
});

test("story photographs are optional and use the same approved sources as website photos", () => {
  const content = createEmptyWebsiteContent({ brideName: "Riya", groomName: "Aarav", weddingDate: null, venue: "", location: "" });
  const chapter = { title: "Our first meeting", date: "", place: "", copy: "", note: "" };
  const photoSrc = "/api/v1/public/weddings/test-wedding/gallery/0123456789abcdef01234567";
  assert.equal(websiteContentSchema.parse({ ...content, story: [chapter] }).story[0].photoSrc, undefined);
  assert.equal(websiteContentSchema.parse({ ...content, story: [{ ...chapter, photoSrc }] }).story[0].photoSrc, photoSrc);
  assert.equal(websiteContentSchema.safeParse({ ...content, story: [{ ...chapter, photoSrc: "https://example.test/photo.jpg" }] }).success, false);
});

test("new wedding content starts empty but matches the public site schema", () => {
  const content = createEmptyWebsiteContent({
    brideName: "Riya", groomName: "Aarav", weddingDate: "2027-02-14",
    venue: "Garden Palace", location: "Udaipur, Rajasthan",
  });
  assert.equal(content.couple, "Riya & Aarav");
  assert.equal(content.dateLabel, "February 14, 2027");
  assert.deepEqual(content.events, []);
  assert.deepEqual(content.story, []);
  assert.equal(websiteContentSchema.safeParse(content).success, true);
});

test("website content validation rejects invalid dates and incomplete event records", () => {
  const content = createEmptyWebsiteContent({ brideName: "Riya", groomName: "Aarav", weddingDate: null, venue: "", location: "" });
  assert.equal(websiteContentSchema.safeParse({ ...content, date: "14/02/2027" }).success, false);
  assert.equal(websiteContentSchema.safeParse({ ...content, events: [{ id: "event-1", title: "" }] }).success, false);
});

test("events default to public for legacy content and can be marked invitation-only", () => {
  const content = createEmptyWebsiteContent({ brideName: "Riya", groomName: "Aarav", weddingDate: null, venue: "", location: "" });
  const legacyEvent = { id: "event-1", title: "Ceremony", date: "2027-02-14", dateLabel: "Feb 14", startTime: "10:00", endTime: "11:00", ceremony: "Wedding", venue: "Palace", address: "Udaipur", description: "", attire: "", note: "" };
  const legacy = websiteContentSchema.parse({ ...content, events: [legacyEvent] });
  assert.equal(legacy.events[0].visibility, "PUBLIC");
  const privateEvent = websiteContentSchema.parse({ ...content, events: [{ ...legacyEvent, visibility: "PRIVATE" }] });
  assert.equal(privateEvent.events[0].visibility, "PRIVATE");
  assert.equal(websiteContentSchema.safeParse({ ...content, events: [{ ...legacyEvent, visibility: "UNLISTED" }] }).success, false);
  const mixed = websiteContentSchema.parse({ ...content, events: [legacyEvent, { ...legacyEvent, id: "event-2", visibility: "PRIVATE" }] });
  assert.deepEqual(getPublicWebsiteContent(mixed).events.map((event) => event.id), ["event-1"]);
});

test("website content validation enforces URL and collection constraints", () => {
  const content = createEmptyWebsiteContent({ brideName: "Riya", groomName: "Aarav", weddingDate: null, venue: "", location: "" });
  assert.equal(websiteContentSchema.safeParse({ ...content, gallery: [{ src: "not-a-url", alt: "", title: "", caption: "" }] }).success, false);
  assert.equal(websiteContentSchema.safeParse({ ...content, story: Array.from({ length: 13 }, (_, i) => ({ date: "", place: "", title: `Chapter ${i}`, copy: "", note: "" })) }).success, false);
});
