import { z } from "zod";

export const websiteTemplateSchema = z.enum(["EDITORIAL_ROMANCE", "MODERN_CLASSIC", "INDIAN_CONTEMPORARY", "INTIMATE_CELEBRATION"]);
export type WebsiteTemplateId = z.infer<typeof websiteTemplateSchema>;
const websiteDateFormat = new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" });

export function websiteDateLabel(date: string | null) {
  return date && z.iso.date().safeParse(date).success ? websiteDateFormat.format(new Date(`${date}T12:00:00Z`)) : "";
}

const text = (max: number) => z.string().trim().max(max);
const websiteImageUrl = z.string().refine((value) => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "lh3.googleusercontent.com";
  } catch {
    return false;
  }
}, "Choose an image from the approved media host.");
const eventTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a valid time.");
const eventVisibility = z.enum(["PUBLIC", "PRIVATE"]);
const mapsUrl = text(2048).refine((value) => {
  if (!value) return true;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
    if (url.hostname === "maps.app.goo.gl") return url.pathname.length > 1;
    const googleMapsPath = url.pathname === "/maps" || url.pathname.startsWith("/maps/");
    if (["maps.google.com", "maps.google.co.in"].includes(url.hostname)) return googleMapsPath || url.pathname === "/";
    return googleMapsPath && ["google.com", "www.google.com", "google.co.in", "www.google.co.in", "goo.gl"].includes(url.hostname);
  } catch {
    return false;
  }
}, "Enter a valid HTTPS Google Maps link.");

const youtubeLivestreamUrl = text(2048).transform((value, ctx) => {
  if (!value) return "";
  let videoId: string | undefined;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password && !url.port) {
      if (url.hostname === "youtu.be") {
        videoId = /^\/([\w-]{11})\/?$/.exec(url.pathname)?.[1];
      } else if (["youtube.com", "www.youtube.com", "m.youtube.com"].includes(url.hostname)) {
        const watchIds = url.searchParams.getAll("v");
        videoId = url.pathname === "/watch" && watchIds.length === 1
          ? watchIds[0]
          : /^\/live\/([\w-]{11})\/?$/.exec(url.pathname)?.[1];
      }
    }
  } catch {
    // Treat malformed URLs like unsupported YouTube links.
  }
  if (videoId && /^[\w-]{11}$/.test(videoId)) return `https://www.youtube.com/watch?v=${videoId}`;

  ctx.addIssue({ code: "custom", message: "Enter an HTTPS YouTube livestream link for a specific video." });
  return z.NEVER;
});

export const websiteEventSchema = z.object({
  id: z.string().trim().min(1).max(64), title: text(120).min(1), date: z.iso.date(), dateLabel: text(80),
  startTime: eventTime, endTime: z.union([eventTime, z.literal("")]).optional(),
  ceremony: text(80), venue: text(200), address: text(300), description: text(1500), attire: text(200), note: text(300),
  mapsUrl: mapsUrl.optional(),
  youtubeLivestreamUrl: youtubeLivestreamUrl.optional(),
  visibility: eventVisibility.default("PUBLIC"),
});
export const eventTimeOrderMessage = "End time must be after start time.";
export const createEventSchema = websiteEventSchema.omit({ id: true }).extend({
  endTime: eventTime,
  venue: text(200).min(1, "Enter a venue name."),
  address: text(300).min(1, "Enter a venue address."),
}).refine((event) => event.endTime > event.startTime, { path: ["endTime"], message: eventTimeOrderMessage });
export const editEventSchema = websiteEventSchema.omit({ id: true, visibility: true }).partial()
  .extend({
    visibility: eventVisibility.optional(), endTime: eventTime.optional(),
    venue: createEventSchema.shape.venue.optional(), address: createEventSchema.shape.address.optional(),
  });
export const MAX_WEBSITE_EVENTS = 30;

const artworkSchema = z.object({ src: websiteImageUrl, alt: text(300).min(1), title: text(160) });
const contentSchema = z.object({
  couple: text(160).min(1), bride: text(120).min(1), groom: text(120).min(1),
  date: z.iso.date().nullable(), dateLabel: text(80), location: text(160), venue: text(200), heroLine: text(200),
  invitation: z.object({ title: text(160), copy: text(1500), hostLine: text(500), location: text(200) }),
  story: z.array(z.object({ date: text(80), place: text(100), title: text(120).min(1), copy: text(2000), note: text(200), photoSrc: websiteImageUrl.optional() })).max(12),
  events: z.array(websiteEventSchema).max(MAX_WEBSITE_EVENTS),
  songs: z.array(z.object({ title: text(160).min(1), film: text(120), suggestedBy: text(120), votes: z.number().int().min(0).max(1_000_000) })).max(100),
  artwork: z.array(artworkSchema).max(50).default([]),
  venueStory: text(3000), venueAddress: text(500),
  venueDetails: z.array(z.object({ icon: text(50), title: text(160), text: text(500) })).max(20),
  rsvpDeadline: text(80), conciergePhone: text(32),
});

function normalizeWebsiteArtwork(input: unknown) {
  if (!input || typeof input !== "object") return input;
  const { gallery: legacyArtwork, ...content } = input as Record<string, unknown>;
  if (content.artwork === undefined && Array.isArray(legacyArtwork)) {
    content.artwork = legacyArtwork.flatMap((photo: unknown) => {
      const parsed = artworkSchema.safeParse(photo);
      return parsed.success ? [parsed.data] : [];
    });
  }
  if (Array.isArray(content.story)) {
    content.story = content.story.map((chapter: unknown) => {
      if (!chapter || typeof chapter !== "object" || !("photoSrc" in chapter) ||
        typeof chapter.photoSrc !== "string" ||
        !/^\/api\/v1\/public\/weddings\/[a-z0-9-]+\/gallery\/[a-f\d]{24}$/i.test(chapter.photoSrc)) return chapter;
      return { ...chapter, photoSrc: undefined };
    });
  }
  return content;
}

// Old snapshots can contain images from the retired upload paths. Keep independent artwork.
export const websiteContentSchema = z.preprocess(normalizeWebsiteArtwork, contentSchema);
export const websiteDraftUpdateContentSchema = z.preprocess(normalizeWebsiteArtwork, contentSchema.partial({ events: true }));

export type WebsiteContent = z.infer<typeof websiteContentSchema>;
export type WeddingEvent = WebsiteContent["events"][number];

export function getInvitationEvents(content: WebsiteContent, eventIds: readonly string[]) {
  const assigned = new Set(eventIds);
  return content.events.filter((event) => assigned.has(event.id));
}

export function createEmptyWebsiteContent(input: {
  brideName: string;
  groomName: string;
  weddingDate: string | null;
  venue: string;
  location: string;
}): WebsiteContent {
  const fullTitle = `${input.brideName} & ${input.groomName}`;
  const couple = fullTitle.length <= 160 ? fullTitle : `${input.brideName.slice(0, 78).trim()} & ${input.groomName.slice(0, 78).trim()}`;
  const dateLabel = websiteDateLabel(input.weddingDate);
  return {
    couple, bride: input.brideName, groom: input.groomName, date: input.weddingDate,
    dateLabel, location: input.location.slice(0, 160).trim(), venue: input.venue, heroLine: "Together Forever",
    invitation: { title: couple, copy: "", hostLine: "", location: [input.venue, input.location].filter(Boolean).join(" · ").slice(0, 200).trim() },
    story: [], events: [], songs: [], artwork: [], venueStory: "", venueAddress: [input.venue, input.location].filter(Boolean).join(", "), venueDetails: [], rsvpDeadline: "", conciergePhone: "",
  };
}
