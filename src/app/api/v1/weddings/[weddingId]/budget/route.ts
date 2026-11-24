import type { NextRequest } from "next/server";
import { budgetSchema } from "@/modules/budget/budget-schema";
import { getWeddingBudget, setWeddingBudget } from "@/modules/budget/services/wedding-budget";
import { requireWeddingPlanner } from "@/modules/website/services/website-access";
import { assertSameOrigin } from "@/server/auth/session";
import { errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";

type RouteProps = { params: Promise<{ weddingId: string }> };

export async function GET(request: NextRequest, { params }: RouteProps) {
  try {
    const { weddingId } = await params;
    const access = await requireWeddingPlanner(request, weddingId);
    return Response.json({ success: true, data: await getWeddingBudget(access.weddingId) }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) { return errorResponse(error); }
}

export async function PUT(request: NextRequest, { params }: RouteProps) {
  try {
    assertSameOrigin(request);
    const { weddingId } = await params;
    const access = await requireWeddingPlanner(request, weddingId);
    const input = budgetSchema.parse(await readJson(request));
    const budgetPaise = await setWeddingBudget(access.weddingId, input.budgetPaise);
    return Response.json({ success: true, data: { budgetPaise } });
  } catch (error) { return errorResponse(error); }
}
