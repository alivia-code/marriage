import { cookies } from "next/headers";
import { googleSignInEnabled } from "@/config/env";
import { AuthForm } from "@/modules/auth/components/auth-form";
import { googleLinkCookie, readGoogleLink } from "@/modules/auth/services/google-account-link";
import { workspaceInvitationReturnPath } from "@/modules/auth/workspace-invitation-return";
import { redirectAuthenticatedUser } from "@/server/auth/redirect-authenticated-user";

export const metadata = { title: "Sign in | Make My Marriage" };
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ google_link?: string; return_to?: string }> }) {
  const query = await searchParams;
  const pendingLink = query.google_link === "1" && readGoogleLink((await cookies()).get(googleLinkCookie)?.value);
  if (!pendingLink) await redirectAuthenticatedUser();
  const returnTo = pendingLink ? pendingLink.returnTo : workspaceInvitationReturnPath(query.return_to);
  return <AuthForm mode="login" googleEnabled={googleSignInEnabled} linkGoogle={Boolean(pendingLink)} initialReturnTo={returnTo} />;
}
