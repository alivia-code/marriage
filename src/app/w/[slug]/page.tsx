import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicWeddingHomepage } from "@/modules/website/components/public-wedding-homepage";
import { getPublishedWeddingBySlug } from "@/modules/website/services/publication";
import { ApiError } from "@/server/errors/api-error";
import type { WebsiteTemplateId } from "@/modules/website/website-content";

type WeddingPageProps = { params: Promise<{ slug: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: WeddingPageProps): Promise<Metadata> {
  const { slug } = await params;
  try {
    const { wedding, publication } = await getPublishedWeddingBySlug(slug);
    return { title: `${wedding.title} — ${wedding.location}`, description: `Wedding celebration for ${publication.content.couple} in ${publication.content.location}.` };
  } catch {
    return { title: "Wedding Website | Make My Marriage" };
  }
}

export default async function WeddingPage({ params }: WeddingPageProps) {
  const { slug } = await params;
  try {
    const { publication } = await getPublishedWeddingBySlug(slug, true);
    return <PublicWeddingHomepage wedding={publication.content} templateId={publication.templateId satisfies WebsiteTemplateId} personalization={publication.personalization} />;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
}
