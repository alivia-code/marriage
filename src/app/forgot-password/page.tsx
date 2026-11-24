import { PasswordRecoveryForm } from "@/modules/auth/components/password-recovery-form";
import { workspaceInvitationReturnPath } from "@/modules/auth/workspace-invitation-return";

export const metadata = { title: "Reset password | Make My Marriage" };

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ return_to?: string }> }) {
  return <PasswordRecoveryForm returnTo={workspaceInvitationReturnPath((await searchParams).return_to)} />;
}
