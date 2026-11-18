import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WeddingModel } from "@/server/db/models/wedding";
import { ApiError } from "@/server/errors/api-error";
import { connectToDatabase } from "@/server/db/mongodb";
import { resolveGalleryAccess } from "@/modules/gallery/services/access";
import { GalleryAccessClient } from "@/modules/gallery/components/gallery-access-client";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Private wedding gallery | Make My Marriage", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function GalleryAccessPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  try {
    const { link } = await resolveGalleryAccess(token, "landing");
    await connectToDatabase();
    const wedding = await WeddingModel.findOne({ _id: link.weddingId, status: "ACTIVE" }).select("weddingTitle").lean();
    if (!wedding) notFound();
    return <GalleryAccessClient token={token} title={wedding.weddingTitle} eventId={link.eventId ?? undefined} canUpload={link.canUpload} canViewApproved={link.canViewApproved} />;
  } catch (error) {
    if (error instanceof ApiError && [401, 403, 404].includes(error.status)) notFound();
    throw error;
  }
}
