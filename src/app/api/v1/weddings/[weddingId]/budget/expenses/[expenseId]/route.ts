import type { NextRequest } from "next/server";
import { expenseSchema } from "@/modules/budget/budget-schema";
import { deleteWeddingExpense, editWeddingExpense } from "@/modules/budget/services/wedding-budget";
import { requireWeddingPlanner } from "@/modules/website/services/website-access";
import { assertSameOrigin } from "@/server/auth/session";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";

type RouteProps = { params: Promise<{ weddingId: string; expenseId: string }> };

async function expenseAccess(request: NextRequest, { params }: RouteProps) {
  assertSameOrigin(request);
  const { weddingId, expenseId } = await params;
  const access = await requireWeddingPlanner(request, weddingId);
  if (!/^[a-f0-9]{24}$/i.test(expenseId)) {
    throw new ApiError({ code: "EXPENSE_NOT_FOUND", message: "Expense not found.", status: 404 });
  }
  return { weddingId: access.weddingId, expenseId };
}

export async function PUT(request: NextRequest, props: RouteProps) {
  try {
    const { weddingId, expenseId } = await expenseAccess(request, props);
    const expense = await editWeddingExpense(weddingId, expenseId, expenseSchema.parse(await readJson(request)));
    return Response.json({ success: true, data: { expense } });
  } catch (error) { return errorResponse(error); }
}

export async function DELETE(request: NextRequest, props: RouteProps) {
  try {
    const { weddingId, expenseId } = await expenseAccess(request, props);
    await deleteWeddingExpense(weddingId, expenseId);
    return Response.json({ success: true, data: { deleted: true } });
  } catch (error) { return errorResponse(error); }
}
