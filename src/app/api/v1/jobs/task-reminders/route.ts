import { createHash, timingSafeEqual } from "node:crypto";
import { env } from "@/config/env";

export const dynamic = "force-dynamic";
const hash = (value: string) => createHash("sha256").update(value).digest();
const headers = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const authorization = request.headers.get("authorization");
  if (!env.CRON_SECRET || !authorization || !timingSafeEqual(hash(authorization), hash(`Bearer ${env.CRON_SECRET}`))) {
    return Response.json({ success: false, message: "Unauthorized" }, { status: 401, headers });
  }
  return Response.json({ success: true, message: "Task reminders are paused." }, { headers });
}
