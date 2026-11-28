import test from "node:test";
import assert from "node:assert/strict";
import { createEmptyWebsiteContent, createEventSchema, editEventSchema, getInvitationEvents, websiteEventSchema, websiteContentSchema } from "../src/modules/website/website-content.ts";
import { getWeddingMonogram } from "../src/modules/website/wedding-monogram.ts";

test("the monogram can be calculated outside the client component tree", () => {
  assert.equal(getWeddingMonogram({ bride: " Riya Sharma ", groom: "Aarav Kapoor" }), "RA");
  assert.equal(getWeddingMonogram({ bride: "", groom: "" }), "♥");
});

test("story photographs are optional and use the same approved sources as website photos", () => {
  const content = createEmptyWebsiteContent({ brideName: "Riya", groomName: "Aarav", weddingDate: null, venue: "", location: "" });
  const chapter = { title: "Our first meeting", date: "", place: "", copy: "", note: "" };
  const photoSrc = "https://lh3.googleusercontent.com/independent-wedding-artwork";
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
  assert.deepEqual(getInvitationEvents(mixed, []), []);
  assert.deepEqual(getInvitationEvents(mixed, ["event-1"]).map((event) => event.id), ["event-1"]);
  assert.deepEqual(getInvitationEvents(mixed, ["event-2"]).map((event) => event.id), ["event-2"]);
});

test("website content validation enforces URL and collection constraints", () => {
  const content = createEmptyWebsiteContent({ brideName: "Riya", groomName: "Aarav", weddingDate: null, venue: "", location: "" });
  assert.equal(websiteContentSchema.safeParse({ ...content, artwork: [{ src: "not-a-url", alt: "", title: "" }] }).success, false);
  assert.equal(websiteContentSchema.safeParse({ ...content, story: Array.from({ length: 13 }, (_, i) => ({ date: "", place: "", title: `Chapter ${i}`, copy: "", note: "" })) }).success, false);
});

test("legacy upload references do not block old drafts and publications after Gallery removal", () => {
  const content = createEmptyWebsiteContent({ brideName: "Riya", groomName: "Aarav", weddingDate: null, venue: "", location: "" });
  delete content.artwork;
  const retired = "/api/v1/public/weddings/test-wedding/gallery/0123456789abcdef01234567";
  const external = "https://lh3.googleusercontent.com/retained-wedding-artwork";
  const chapter = { title: "Our first meeting", date: "", place: "", copy: "", note: "" };
  const parsed = websiteContentSchema.parse({ ...content, story: [{ ...chapter, photoSrc: retired }, { ...chapter, photoSrc: external }],
    gallery: [{ src: retired, alt: "Retired upload", title: "" }, { src: external, alt: "Retained artwork", title: "" }] });
  assert.equal(parsed.story[0].photoSrc, undefined);
  assert.equal(parsed.story[1].photoSrc, external);
  assert.deepEqual(parsed.artwork, [{ src: external, alt: "Retained artwork", title: "" }]);
  assert.equal("gallery" in parsed, false);
});

test("new events require venue details and an end time after the start", () => {
  const event = { id: "legacy", title: "Mehendi", date: "2026-12-15", dateLabel: "", startTime: "11:00",
    venue: "Royal Garden", address: "MG Road, Pune", ceremony: "", description: "", attire: "", note: "" };
  assert.equal(websiteEventSchema.parse(event).endTime, undefined);
  assert.equal(createEventSchema.safeParse(event).success, false);
  assert.equal(createEventSchema.safeParse({ ...event, endTime: "11:00" }).success, false);
  assert.equal(createEventSchema.safeParse({ ...event, endTime: "14:00", venue: " " }).success, false);
  assert.equal(createEventSchema.safeParse({ ...event, endTime: "14:00", address: " " }).success, false);
  assert.equal(createEventSchema.safeParse({ ...event, endTime: "14:00" }).success, true);
  assert.deepEqual(editEventSchema.parse({ title: "Mehendi Ceremony" }), { title: "Mehendi Ceremony" });
  for (const field of ["startTime", "endTime", "date", "venue", "address"]) {
    assert.equal(editEventSchema.safeParse({ [field]: "" }).success, false);
  }
});

test("directions accept Google Maps links and reject unrelated or unsafe URLs", () => {
  for (const mapsUrl of ["", "https://www.google.com/maps/search/?api=1&query=Pune", "https://maps.app.goo.gl/abc123"]) {
    assert.equal(editEventSchema.parse({ mapsUrl }).mapsUrl, mapsUrl);
  }
  for (const mapsUrl of ["javascript:alert(1)", "https://www.google.com.example.test/maps", "https://example.test/maps", "http://www.google.com/maps", "https://www.google.com/url?q=https://example.test"]) {
    assert.equal(editEventSchema.safeParse({ mapsUrl }).success, false);
  }
});

test("event livestreams accept specific HTTPS YouTube links and normalize them to a watch URL", () => {
  const videoId = "AbC_123-xYz";
  const watch = `https://www.youtube.com/watch?v=${videoId}`;
  for (const youtubeLivestreamUrl of [watch, `https://youtu.be/${videoId}?si=tracking`, `https://youtube.com/live/${videoId}?si=tracking`]) {
    assert.equal(editEventSchema.parse({ youtubeLivestreamUrl }).youtubeLivestreamUrl, watch);
  }
  assert.deepEqual(editEventSchema.parse({}), {});
  assert.equal(editEventSchema.parse({ youtubeLivestreamUrl: "" }).youtubeLivestreamUrl, "");
  for (const youtubeLivestreamUrl of [
    `http://www.youtube.com/live/${videoId}`, `https://www.youtube.com.example.test/live/${videoId}`,
    `https://user@www.youtube.com/live/${videoId}`, `https://youtu.be:8443/${videoId}`,
    `https://youtube.com/redirect?q=${watch}`, `https://youtube.com/@channel/live`,
    `https://youtube.com/watch?v=${videoId}&v=other`, "https://youtu.be/short", "javascript:alert(1)",
  ]) {
    assert.equal(editEventSchema.safeParse({ youtubeLivestreamUrl }).success, false);
  }
});
