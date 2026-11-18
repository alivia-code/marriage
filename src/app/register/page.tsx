import { AuthForm } from "@/modules/auth/components/auth-form";

export const metadata = { title: "Create account | Make My Marriage" };

export default function RegisterPage() {
  return <AuthForm mode="register" />;
}
