import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PasswordRecoveryForm } from "@/modules/auth/components/password-recovery-form";

export const metadata: Metadata = { title: "Choose a new password | Make My Marriage", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function ResetPasswordPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) notFound();
  return <PasswordRecoveryForm token={token} />;
}
