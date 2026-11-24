import { z } from "zod";

export const websiteTemplateSchema = z.enum(["EDITORIAL_ROMANCE", "MODERN_CLASSIC", "INDIAN_CONTEMPORARY", "INTIMATE_CELEBRATION"]);
export type WebsiteTemplateId = z.infer<typeof websiteTemplateSchema>;

const text = (max: number) => z.string().trim().max(max);
const websiteImageUrl = z.string().refine((value) => {
  if (/^\/api\/v1\/public\/weddings\/[a-z0-9-]+\/gallery\/[a-f\d]{24}$/i.test(value)) return true;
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

export const websiteEventSchema = z.object({
  id: z.string().trim().min(1).max(64), title: text(120).min(1), date: z.iso.date(), dateLabel: text(80),
  startTime: eventTime, endTime: z.union([eventTime, z.literal("")]).optional(),
  ceremony: text(80), venue: text(200), address: text(300), description: text(1500), attire: text(200), note: text(300),
  mapsUrl: mapsUrl.optional(),
  visibility: eventVisibility.default("PUBLIC"),
});
export const eventTimeOrderMessage = "End time must be after start time.";
export const createEventSchema = websiteEventSchema.omit({ id: true }).extend({
  endTime: eventTime,
  venue: text(200).min(1, "Enter a venue name."),
  address: text(300).min(1, "Enter a venue address."),
}).refine((event) => event.endTime > event.startTime, { path: ["endTime"], message: eventTimeOrderMessage });
export const editEventSchema = websiteEventSchema.omit({ id: true, visibility: true }).partial()
  .extend({ visibility: eventVisibility.optional() });
export const MAX_WEBSITE_EVENTS = 30;

export const websiteContentSchema = z.object({
  couple: text(160).min(1), bride: text(120).min(1), groom: text(120).min(1),
  date: z.iso.date().nullable(), dateLabel: text(80), location: text(160), venue: text(200), heroLine: text(200),
  invitation: z.object({ title: text(160), copy: text(1500), hostLine: text(500), location: text(200) }),
  story: z.array(z.object({ date: text(80), place: text(100), title: text(120).min(1), copy: text(2000), note: text(200), photoSrc: websiteImageUrl.optional() })).max(12),
  events: z.array(websiteEventSchema).max(MAX_WEBSITE_EVENTS),
  songs: z.array(z.object({ title: text(160).min(1), film: text(120), suggestedBy: text(120), votes: z.number().int().min(0).max(1_000_000) })).max(100),
  gallery: z.array(z.object({ src: websiteImageUrl, alt: text(300).min(1), title: text(160), caption: text(500) })).max(50),
  venueStory: text(3000), venueAddress: text(500),
  venueDetails: z.array(z.object({ icon: text(50), title: text(160), text: text(500) })).max(20),
  rsvpDeadline: text(80), conciergePhone: text(32),
});

export type WebsiteContent = z.infer<typeof websiteContentSchema>;
export type WeddingEvent = WebsiteContent["events"][number];
export type WeddingImage = WebsiteContent["gallery"][number];

export function getPublicWebsiteContent(content: WebsiteContent): WebsiteContent {
  return { ...content, events: content.events.filter((event) => event.visibility === "PUBLIC") };
}

export function createEmptyWebsiteContent(input: {
  brideName: string;
  groomName: string;
  weddingDate: string | null;
  venue: string;
  location: string;
}): WebsiteContent {
  const couple = `${input.brideName} & ${input.groomName}`;
  const dateLabel = input.weddingDate
    ? new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${input.weddingDate}T12:00:00Z`))
    : "";
  return {
    couple, bride: input.brideName, groom: input.groomName, date: input.weddingDate,
    dateLabel, location: input.location, venue: input.venue, heroLine: "Together Forever",
    invitation: { title: couple, copy: "", hostLine: "", location: [input.venue, input.location].filter(Boolean).join(" · ") },
    story: [], events: [], songs: [], gallery: [], venueStory: "", venueAddress: [input.venue, input.location].filter(Boolean).join(", "), venueDetails: [], rsvpDeadline: "", conciergePhone: "",
  };
}
