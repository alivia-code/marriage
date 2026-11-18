import { AuthForm } from "@/modules/auth/components/auth-form";

export const metadata = { title: "Sign in | Make My Marriage" };

export default function LoginPage() {
  return <AuthForm mode="login" />;
}
