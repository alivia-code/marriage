import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { PartnerInvitationAccept } from "@/modules/dashboard/components/partner-invitation-accept";
import { findMemberInvitation } from "@/modules/members/service";
import { getAuthenticatedAccountFromToken, SESSION_COOKIE } from "@/server/auth/session";
import { connectToDatabase } from "@/server/db/mongodb";
import { WeddingModel } from "@/server/db/models/wedding";
import { ApiError } from "@/server/errors/api-error";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Workspace invitation | Make My Marriage", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function PartnerInvitationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) notFound();
  await connectToDatabase();
  const invitation = await findMemberInvitation(token);
  if (!invitation) notFound();
  const wedding = await WeddingModel.findOne({ _id: invitation.weddingId, status: "ACTIVE" }).select("weddingTitle").lean();
  if (!wedding) notFound();
  const cookieStore = await cookies();
  let accountState: "signed-out" | "mismatch" | "unverified" | "incomplete" | "ready" = "signed-out";
  try {
    const account = await getAuthenticatedAccountFromToken(cookieStore.get(SESSION_COOKIE)?.value);
    if (account.email?.toLowerCase() !== invitation.invitedEmail) accountState = "mismatch";
    else if (account.emailVerifiedFor !== account.email) accountState = "unverified";
    else accountState = account.phoneNumber ? "ready" : "incomplete";
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
  }
  return <PartnerInvitationAccept token={token} weddingTitle={wedding.weddingTitle} role={invitation.role ?? "ADMIN"} accountState={accountState} />;
}
