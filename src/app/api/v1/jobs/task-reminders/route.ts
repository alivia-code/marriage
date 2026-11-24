import { createHash, timingSafeEqual } from "node:crypto";
import { env } from "@/config/env";
import { sendUpcomingTaskReminders } from "@/modules/tasks/services/task-reminders";
import { errorResponse } from "@/server/errors/api-error";

export const dynamic = "force-dynamic";
const hash = (value: string) => createHash("sha256").update(value).digest();
const headers = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const authorization = request.headers.get("authorization");
  if (!env.CRON_SECRET || !authorization || !timingSafeEqual(hash(authorization), hash(`Bearer ${env.CRON_SECRET}`))) {
    return Response.json({ success: false, message: "Unauthorized" }, { status: 401, headers });
  }
  if (!env.RESEND_API_KEY || !env.RESEND_FROM_EMAIL || !env.NEXT_PUBLIC_APP_URL) {
    return Response.json({ success: false, message: "Task reminder email is not configured." }, { status: 503, headers });
  }
  try {
    const checklistUrl = new URL("/dashboard#tasks", env.NEXT_PUBLIC_APP_URL).href;
    const data = await sendUpcomingTaskReminders(checklistUrl);
    return Response.json({ success: data.failed === 0, data }, { status: data.failed ? 502 : 200, headers });
  } catch (error) {
    return errorResponse(error);
  }
}
