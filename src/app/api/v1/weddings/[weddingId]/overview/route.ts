import { NextRequest, NextResponse } from "next/server";
import { getDashboardOverview } from "@/modules/dashboard/services/overview";
import { requireWeddingPlanner } from "@/modules/website/services/website-access";
import { errorResponse } from "@/server/errors/api-error";

export async function GET(request: NextRequest, { params }: { params: Promise<{ weddingId: string }> }) {
  try {
    const { weddingId } = await params;
    const access = await requireWeddingPlanner(request, weddingId);
    const data = await getDashboardOverview(access.weddingId, access.role === "ADMIN");
    return NextResponse.json({ success: true, data }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
