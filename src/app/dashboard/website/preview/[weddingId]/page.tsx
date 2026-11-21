import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getAuthenticatedAccountFromToken, SESSION_COOKIE } from "@/server/auth/session";
import { connectToDatabase } from "@/server/db/mongodb";
import { WebsiteDraftModel } from "@/server/db/models/website-draft";
import { WeddingEventModel } from "@/server/db/models/wedding-event";
import { WeddingModel } from "@/server/db/models/wedding";
import { ApiError } from "@/server/errors/api-error";
import { requireWeddingAdminForAccount } from "@/modules/website/services/website-access";
import { websiteContentSchema, websiteTemplateSchema } from "@/modules/website/website-content";
import { PublicWeddingHomepage } from "@/modules/website/components/public-wedding-homepage";
import { prepareGuestWebsiteContent } from "@/modules/website/services/publication";

export const dynamic = "force-dynamic";
export const metadata = { title: "Private wedding website preview | Make My Marriage", robots: { index: false, follow: false } };

export default async function WeddingWebsitePreview({ params }: { params: Promise<{ weddingId: string }> }) {
  const { weddingId } = await params;
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  try {
    await connectToDatabase();
    const account = await getAuthenticatedAccountFromToken(token);
    await requireWeddingAdminForAccount(account._id, weddingId);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect("/login");
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
  const [draft, wedding, events] = await Promise.all([
    WebsiteDraftModel.findOne({ weddingId }).lean(),
    WeddingModel.findOne({ _id: weddingId, status: "ACTIVE" }).select("slug").lean(),
    WeddingEventModel.find({ weddingId, isIncludedInDraft: true }).sort({ "draftData.date": 1, "draftData.startTime": 1, _id: 1 }).lean(),
  ]);
  if (!draft || !wedding) notFound();
  const content = websiteContentSchema.safeParse({ ...draft.content, events: events.map((event) => event.draftData) });
  const template = websiteTemplateSchema.safeParse(draft.templateId);
  if (!content.success || !template.success) notFound();
  const guestContent = await prepareGuestWebsiteContent(wedding, content.data);
  return <PublicWeddingHomepage wedding={guestContent} templateId={template.data} preview photoUrl={(src) => {
    const uploadedPhoto = /^\/api\/v1\/public\/weddings\/[a-z0-9-]+\/gallery\/([a-f\d]{24})$/i.exec(src);
    return uploadedPhoto ? `/api/v1/weddings/${weddingId}/gallery/uploads/${uploadedPhoto[1]}/image` : src;
  }} />;
}
