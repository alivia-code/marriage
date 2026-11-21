import { WebsitePublicationModel } from "@/server/db/models/website-publication";
import type { Types } from "mongoose";
import { WeddingModel } from "@/server/db/models/wedding";
import { connectToDatabase } from "@/server/db/mongodb";
import { ApiError } from "@/server/errors/api-error";
import { GallerySettingsModel } from "@/server/db/models/gallery-settings";
import { GalleryUploadModel } from "@/server/db/models/gallery-upload";
import { getPublicWebsiteContent, websiteContentSchema, websiteTemplateSchema, type WebsiteContent } from "@/modules/website/website-content";
import { getAuthorizedGuestInvitation } from "@/modules/invitations/services/guest-invitation";

export async function getPublishedWeddingBySlug(slug: string) {
  await connectToDatabase();
  const wedding = await WeddingModel.findOne({ slug, status: "ACTIVE", websiteVisibility: "PUBLIC" }).select("weddingTitle slug weddingDate location").lean();
  return readPublication(wedding);
}

export async function getInvitedWeddingPublication(token: string) {
  const invitation = await getAuthorizedGuestInvitation(token);
  const wedding = await WeddingModel.findOne({ _id: invitation.weddingId, status: "ACTIVE" }).select("slug websiteVisibility").lean();
  const isPublic = wedding?.websiteVisibility === "PUBLIC";
  const { publication } = await readPublication(wedding, isPublic);
  if (!isPublic) {
    const invitedEventIds = new Set(invitation.events.map((event) => event.id));
    publication.content.events = publication.content.events.filter((event) => invitedEventIds.has(event.id));
  }
  return { invitation, publication };
}

async function readPublication(wedding: {
  _id: Types.ObjectId;
  slug: string;
  weddingTitle?: string;
  weddingDate?: Date | null;
  location?: unknown;
} | null, allowPublicGallery = true) {
  if (!wedding) throw new ApiError({ code: "NOT_FOUND", message: "Wedding website not found.", status: 404 });
  const publication = await WebsitePublicationModel.findOne({ weddingId: wedding._id, isCurrent: true }).select("version templateId publishedContent publishedAt").lean();
  if (!publication) throw new ApiError({ code: "NOT_FOUND", message: "Wedding website not found.", status: 404 });
  const parsed = websiteContentSchema.safeParse(publication.publishedContent);
  const templateId = websiteTemplateSchema.safeParse(publication.templateId);
  if (!parsed.success || !templateId.success) {
    console.error("Published website snapshot does not match its schema", { weddingId: wedding._id.toString(), version: publication.version });
    throw new ApiError({ code: "PUBLICATION_INVALID", message: "Wedding website is temporarily unavailable.", status: 500 });
  }
  const content = await prepareGuestWebsiteContent(wedding, parsed.data, allowPublicGallery);
  return {
    wedding: { title: wedding.weddingTitle, slug: wedding.slug, date: wedding.weddingDate?.toISOString().slice(0, 10) ?? null, location: wedding.location },
    publication: { version: publication.version, templateId: templateId.data, content, publishedAt: publication.publishedAt },
  };
}

export async function prepareGuestWebsiteContent(
  wedding: { _id: Types.ObjectId; slug: string },
  content: WebsiteContent,
  allowPublicGallery = true,
): Promise<WebsiteContent> {
  const guestContent = getPublicWebsiteContent(content);
  if (!guestContent.gallery.some((photo) => photo.src.startsWith("/api/"))) return guestContent;

  const galleryPrefix = `/api/v1/public/weddings/${wedding.slug}/gallery/`;
  const candidateIds = guestContent.gallery
    .filter((photo) => photo.src.startsWith(galleryPrefix))
    .map((photo) => photo.src.slice(galleryPrefix.length));
  const approvedSources = new Set<string>();
  if (allowPublicGallery && candidateIds.length && await GallerySettingsModel.exists({ weddingId: wedding._id, publicWebsiteEnabled: true })) {
    const photos = await GalleryUploadModel.find({ weddingId: wedding._id, _id: { $in: candidateIds }, approvalStatus: "APPROVED" }).select("_id").lean();
    for (const photo of photos) approvedSources.add(galleryPrefix + photo._id);
  }
  return {
    ...guestContent,
    gallery: guestContent.gallery.filter((photo) => !photo.src.startsWith("/api/") || approvedSources.has(photo.src)),
  };
}
