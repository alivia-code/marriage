import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { RecoveryCodeSettings } from "@/modules/auth/components/recovery-code-settings";
import { getAuthenticatedAccountFromToken, SESSION_COOKIE } from "@/server/auth/session";
import { connectToDatabase } from "@/server/db/mongodb";
import { ApiError } from "@/server/errors/api-error";

export const metadata = { title: "Recovery code | Make My Marriage" };

export default async function RecoveryCodePage() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) redirect("/login");
  await connectToDatabase();
  const account = await getAuthenticatedAccountFromToken(token).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 401) redirect("/login");
    throw error;
  });
  if (!account.phoneNumber || account.email) redirect("/dashboard");
  return <RecoveryCodeSettings />;
}
