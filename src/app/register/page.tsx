import { googleSignInEnabled } from "@/config/env";
import { AuthForm } from "@/modules/auth/components/auth-form";
import { redirectAuthenticatedUser } from "@/server/auth/redirect-authenticated-user";

export const metadata = { title: "Create account | Make My Marriage" };
export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  await redirectAuthenticatedUser();
  return <AuthForm mode="register" googleEnabled={googleSignInEnabled} />;
}
