import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ApiError } from "@/server/errors/api-error";
import { getAuthorizedGuestInvitation } from "@/modules/invitations/services/guest-invitation";
import { getPublishedWeddingBySlug } from "@/modules/website/services/publication";
import { PublicWeddingHomepage } from "@/modules/website/components/public-wedding-homepage";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Wedding invitation | Make My Marriage", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function GuestInvitationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  try {
    const invitation = await getAuthorizedGuestInvitation(token);
    const { publication } = await getPublishedWeddingBySlug(invitation.weddingSlug);
    const visibleEventIds = new Set(publication.content.events.map((event) => event.id));
    const wedding = {
      ...publication.content,
      events: [...publication.content.events, ...invitation.events.filter((event) => event.visibility === "PRIVATE" && !visibleEventIds.has(event.id))],
    };
    return <PublicWeddingHomepage wedding={wedding} templateId={publication.templateId} invitation={{ token, guests: invitation.guests, events: invitation.events }} />;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
}
