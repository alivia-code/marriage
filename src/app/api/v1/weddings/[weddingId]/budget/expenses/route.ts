import type { NextRequest } from "next/server";
import { expenseSchema } from "@/modules/budget/budget-schema";
import { addWeddingExpense } from "@/modules/budget/services/wedding-budget";
import { requireWeddingPlanner } from "@/modules/website/services/website-access";
import { assertSameOrigin } from "@/server/auth/session";
import { errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";

type RouteProps = { params: Promise<{ weddingId: string }> };

export async function POST(request: NextRequest, { params }: RouteProps) {
  try {
    assertSameOrigin(request);
    const { weddingId } = await params;
    const access = await requireWeddingPlanner(request, weddingId);
    const expense = await addWeddingExpense(access.weddingId, expenseSchema.parse(await readJson(request)));
    return Response.json({ success: true, data: { expense } }, { status: 201 });
  } catch (error) { return errorResponse(error); }
}
