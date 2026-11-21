import { AuthForm } from "@/modules/auth/components/auth-form";
import { redirectAuthenticatedUser } from "@/server/auth/redirect-authenticated-user";

export const metadata = { title: "Sign in | Make My Marriage" };
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  await redirectAuthenticatedUser();
  return <AuthForm mode="login" />;
}
