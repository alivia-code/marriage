import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { createHash } from "node:crypto";
import { PartnerInvitationAccept } from "@/modules/dashboard/components/partner-invitation-accept";
import { getAuthenticatedAccountFromToken, SESSION_COOKIE } from "@/server/auth/session";
import { connectToDatabase } from "@/server/db/mongodb";
import { WeddingAdminInvitationModel } from "@/server/db/models/wedding-admin-invitation";
import { WeddingModel } from "@/server/db/models/wedding";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Partner invitation | Make My Marriage", robots: { index: false, follow: false }, referrer: "no-referrer" };
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export default async function PartnerInvitationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) notFound();
  await connectToDatabase();
  const invitation = await WeddingAdminInvitationModel.findOne({ tokenHash: hashToken(token), status: "PENDING", expiresAt: { $gt: new Date() } }).select("weddingId invitedEmail").lean();
  if (!invitation) notFound();
  const wedding = await WeddingModel.findOne({ _id: invitation.weddingId, status: "ACTIVE" }).select("weddingTitle").lean();
  if (!wedding) notFound();
  const cookieStore = await cookies();
  let authenticated = false;
  let completeProfileNeeded = false;
  try {
    const account = await getAuthenticatedAccountFromToken(cookieStore.get(SESSION_COOKIE)?.value);
    authenticated = account.email?.toLowerCase() === invitation.invitedEmail.toLowerCase();
    completeProfileNeeded = authenticated && !account.phoneNumber;
  } catch { authenticated = false; }
  return <PartnerInvitationAccept token={token} email={invitation.invitedEmail} weddingTitle={wedding.weddingTitle} authenticated={authenticated} completeProfileNeeded={completeProfileNeeded} />;
}
