import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getAuthenticatedAccountFromToken, SESSION_COOKIE } from "@/server/auth/session";
import { connectToDatabase } from "@/server/db/mongodb";
import { WebsiteDraftModel } from "@/server/db/models/website-draft";
import { WeddingEventModel } from "@/server/db/models/wedding-event";
import { ApiError } from "@/server/errors/api-error";
import { requireWeddingAdminForAccount } from "@/modules/website/services/website-access";
import { websiteContentSchema, websiteTemplateSchema } from "@/modules/website/website-content";
import { PublicWeddingHomepage } from "@/modules/website/components/public-wedding-homepage";

export const dynamic = "force-dynamic";
export const metadata = { title: "Private wedding website preview | Make My Marriage", robots: { index: false, follow: false } };

export default async function WeddingWebsitePreview({ params }: { params: Promise<{ weddingId: string }> }) {
  const { weddingId } = await params;
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  let account;
  try {
    await connectToDatabase();
    account = await getAuthenticatedAccountFromToken(token);
    await requireWeddingAdminForAccount(account._id, weddingId);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect("/login");
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
  const draft = await WebsiteDraftModel.findOne({ weddingId }).lean();
  if (!draft) notFound();
  const events = await WeddingEventModel.find({ weddingId, isIncludedInDraft: true }).sort({ "draftData.date": 1, "draftData.startTime": 1 }).lean();
  const content = websiteContentSchema.safeParse({ ...draft.content, events: events.map((event) => event.draftData) });
  const template = websiteTemplateSchema.safeParse(draft.templateId);
  if (!content.success || !template.success) notFound();
  return <>
    <div style={{ position: "fixed", zIndex: 100, top: 0, left: 0, right: 0, padding: ".65rem 1rem", background: "#331a21", color: "white", textAlign: "center", fontSize: ".8rem" }}>
      Private draft preview · This version is not public.
    </div>
    <div style={{ paddingTop: "2.5rem" }}><PublicWeddingHomepage wedding={content.data} templateId={template.data} storyPhotoUrl={(src) => {
      const uploadedPhoto = /^\/api\/v1\/public\/weddings\/[a-z0-9-]+\/gallery\/([a-f\d]{24})$/i.exec(src);
      return uploadedPhoto ? `/api/v1/weddings/${weddingId}/gallery/uploads/${uploadedPhoto[1]}/image` : src;
    }} /></div>
  </>;
}
