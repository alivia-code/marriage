import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connectToDatabase } from "@/server/db/mongodb";
import { getAuthenticatedAccountFromToken, SESSION_COOKIE } from "@/server/auth/session";

/**
 * Redirect an already authenticated visitor away from public entry pages.
 * Database failures leave the page public rather than making the landing page unavailable.
 */
export async function redirectAuthenticatedUser() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return;

  try {
    await connectToDatabase();
    await getAuthenticatedAccountFromToken(token);
  } catch {
    return;
  }

  redirect("/dashboard");
}
