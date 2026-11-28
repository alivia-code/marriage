import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { WeddingPersonalizationForm, WeddingSetupComplete } from "@/modules/dashboard/components/wedding-personalization";
import { readPersonalization } from "@/modules/website/personalization";
import { requireWeddingAdminForAccount } from "@/modules/website/services/website-access";
import { getAuthenticatedAccountFromToken, SESSION_COOKIE } from "@/server/auth/session";
import { connectToDatabase } from "@/server/db/mongodb";
import { WebsiteDraftModel } from "@/server/db/models/website-draft";
import { WeddingModel } from "@/server/db/models/wedding";
import { ApiError } from "@/server/errors/api-error";

export const dynamic = "force-dynamic";
export const metadata = { title: "Personalize your wedding | Make My Marriage", robots: { index: false, follow: false } };

export default async function PersonalizePage({ params, searchParams }: {
  params: Promise<{ weddingId: string }>;
  searchParams: Promise<{ edit?: string; complete?: string }>;
}) {
  const { weddingId } = await params;
  const query = await searchParams;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) redirect("/login");
  let accountId: string;
  try {
    await connectToDatabase();
    const account = await getAuthenticatedAccountFromToken(token);
    await requireWeddingAdminForAccount(account._id, weddingId);
    accountId = account._id.toString();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect("/login");
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
  const [wedding, draft] = await Promise.all([
    WeddingModel.findOne({ _id: weddingId, status: "ACTIVE" }).select("weddingTitle").lean(),
    WebsiteDraftModel.findOne({ weddingId }).select("content.bride content.groom personalization setupStatus").lean(),
  ]);
  if (!wedding || !draft) notFound();
  const personalization = readPersonalization(draft.personalization);
  if (query.complete === "1" && draft.setupStatus === "COMPLETE") {
    return <WeddingSetupComplete weddingId={weddingId} title={wedding.weddingTitle} personalization={personalization} />;
  }
  return <WeddingPersonalizationForm key={weddingId} weddingId={weddingId} accountId={accountId} bride={draft.content?.bride ?? "The Bride"} groom={draft.content?.groom ?? "The Groom"} initial={personalization} editing={query.edit === "1" && draft.setupStatus !== "PENDING"} />;
}
