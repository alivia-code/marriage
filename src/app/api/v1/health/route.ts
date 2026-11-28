import { errorResponse } from "@/server/errors/api-error";
import { getMongoHealth } from "@/server/db/mongodb";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const database = await getMongoHealth();
    const isAvailable = database.status === "connected";

    return Response.json(
      {
        success: true,
        message: "Health check completed",
        data: {
          status: isAvailable ? "ok" : "degraded",
          timestamp: new Date().toISOString(),
          database,
        },
      },
      { status: isAvailable ? 200 : 503, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
