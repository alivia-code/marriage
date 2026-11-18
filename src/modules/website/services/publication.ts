import { WebsitePublicationModel } from "@/server/db/models/website-publication";
import { WeddingModel } from "@/server/db/models/wedding";
import { connectToDatabase } from "@/server/db/mongodb";
import { ApiError } from "@/server/errors/api-error";
import { GallerySettingsModel } from "@/server/db/models/gallery-settings";
import { getPublicWebsiteContent, websiteContentSchema, websiteTemplateSchema } from "@/modules/website/website-content";

export async function getPublishedWeddingBySlug(slug: string) {
  await connectToDatabase();
  const wedding = await WeddingModel.findOne({ slug, status: "ACTIVE", websiteVisibility: "PUBLIC" }).select("weddingTitle slug weddingDate location").lean();
  if (!wedding) throw new ApiError({ code: "NOT_FOUND", message: "Wedding website not found.", status: 404 });
  const publication = await WebsitePublicationModel.findOne({ weddingId: wedding._id, isCurrent: true }).select("version templateId publishedContent publishedAt").lean();
  if (!publication) throw new ApiError({ code: "NOT_FOUND", message: "Wedding website not found.", status: 404 });
  const parsed = websiteContentSchema.safeParse(publication.publishedContent);
  const templateId = websiteTemplateSchema.safeParse(publication.templateId);
  if (!parsed.success || !templateId.success) {
    console.error("Published website snapshot does not match its schema", { weddingId: wedding._id.toString(), version: publication.version });
    throw new ApiError({ code: "PUBLICATION_INVALID", message: "Wedding website is temporarily unavailable.", status: 500 });
  }
  const gallerySettings = await GallerySettingsModel.findOne({ weddingId: wedding._id }).select("publicWebsiteEnabled").lean();
  const contentWithPublicEvents = getPublicWebsiteContent(parsed.data);
  const content = gallerySettings?.publicWebsiteEnabled ? contentWithPublicEvents : {
    ...contentWithPublicEvents,
    gallery: contentWithPublicEvents.gallery.filter((photo) => !photo.src.startsWith(`/api/v1/public/weddings/${slug}/gallery/`)),
  };
  return {
    wedding: { title: wedding.weddingTitle, slug: wedding.slug, date: wedding.weddingDate?.toISOString().slice(0, 10) ?? null, location: wedding.location },
    publication: { version: publication.version, templateId: templateId.data, content, publishedAt: publication.publishedAt },
  };
}
