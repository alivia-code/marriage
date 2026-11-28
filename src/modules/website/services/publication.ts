import { WebsitePublicationModel } from "@/server/db/models/website-publication";
import type { Types } from "mongoose";
import { WeddingModel } from "@/server/db/models/wedding";
import { connectToDatabase } from "@/server/db/mongodb";
import { ApiError } from "@/server/errors/api-error";
import { getInvitationEvents, websiteContentSchema, websiteTemplateSchema } from "@/modules/website/website-content";
import { getAuthorizedGuestInvitation } from "@/modules/invitations/services/guest-invitation";
import { readPersonalization } from "@/modules/website/personalization";

export async function getPublishedWeddingBySlug(slug: string, loadPersonalization = false) {
  await connectToDatabase();
  const wedding = await WeddingModel.findOne({ slug, status: "ACTIVE", websiteVisibility: "PUBLIC" }).select("weddingTitle slug weddingDate location").lean();
  return readPublication(wedding, loadPersonalization);
}

export async function getInvitedWeddingPublication(token: string) {
  const invitation = await getAuthorizedGuestInvitation(token);
  const wedding = await WeddingModel.findOne({ _id: invitation.weddingId, status: "ACTIVE" }).select("slug").lean();
  const { publication } = await readPublication(wedding, true, invitation.eventIds);
  return { invitation: { ...invitation, events: publication.content.events }, publication };
}

async function readPublication(wedding: {
  _id: Types.ObjectId;
  slug: string;
  weddingTitle?: string;
  weddingDate?: Date | null;
  location?: unknown;
} | null, loadPersonalization: boolean, eventIds: readonly string[] = []) {
  if (!wedding) throw new ApiError({ code: "NOT_FOUND", message: "Wedding website not found.", status: 404 });
  const publication = await WebsitePublicationModel.findOne({ weddingId: wedding._id, isCurrent: true })
    .select(loadPersonalization ? "version templateId publishedContent publishedAt personalization" : "version templateId publishedContent publishedAt").lean();
  if (!publication) throw new ApiError({ code: "NOT_FOUND", message: "Wedding website not found.", status: 404 });
  const parsed = websiteContentSchema.safeParse(publication.publishedContent);
  const templateId = websiteTemplateSchema.safeParse(publication.templateId);
  if (!parsed.success || !templateId.success) {
    console.error("Published website snapshot does not match its schema");
    throw new ApiError({ code: "PUBLICATION_INVALID", message: "Wedding website is temporarily unavailable.", status: 500 });
  }
  const content = { ...parsed.data, events: getInvitationEvents(parsed.data, eventIds) };
  return {
    wedding: { title: wedding.weddingTitle, slug: wedding.slug, date: wedding.weddingDate?.toISOString().slice(0, 10) ?? null, location: wedding.location },
    publication: {
      version: publication.version, templateId: templateId.data, content, publishedAt: publication.publishedAt,
      ...(loadPersonalization ? { personalization: readPersonalization(publication.personalization) } : {}),
    },
  };
}
