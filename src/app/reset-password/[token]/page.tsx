import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PasswordRecoveryForm } from "@/modules/auth/components/password-recovery-form";
import { workspaceInvitationReturnPath } from "@/modules/auth/workspace-invitation-return";

export const metadata: Metadata = { title: "Choose a new password | Make My Marriage", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function ResetPasswordPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ return_to?: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) notFound();
  return <PasswordRecoveryForm token={token} returnTo={workspaceInvitationReturnPath((await searchParams).return_to)} />;
}
