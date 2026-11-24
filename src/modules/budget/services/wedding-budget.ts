import type { Types } from "mongoose";
import { WeddingModel } from "@/server/db/models/wedding";
import { WeddingExpenseModel } from "@/server/db/models/wedding-expense";
import { ApiError } from "@/server/errors/api-error";
import type { BudgetOverview, ExpenseDetails, WeddingExpense } from "../budget-schema";

function toExpense(record: ExpenseDetails & { _id: Types.ObjectId }): WeddingExpense {
  return { id: record._id.toString(), name: record.name, amountPaise: record.amountPaise,
    category: record.category, paid: record.paid };
}

function weddingNotFound() {
  return new ApiError({ code: "WEDDING_NOT_FOUND", message: "Wedding not found.", status: 404 });
}

function expenseNotFound() {
  return new ApiError({ code: "EXPENSE_NOT_FOUND", message: "Expense not found. Reload to see the current expenses.", status: 404 });
}

export async function getWeddingBudget(weddingId: Types.ObjectId): Promise<BudgetOverview> {
  const wedding = await WeddingModel.findOne({ _id: weddingId, status: "ACTIVE" }).select("budgetPaise").lean();
  if (!wedding) throw weddingNotFound();
  const expenses = await WeddingExpenseModel.find({ weddingId }).sort({ createdAt: -1, _id: -1 }).lean();
  return { budgetPaise: wedding.budgetPaise ?? null, expenses: expenses.map(toExpense) };
}

export async function setWeddingBudget(weddingId: Types.ObjectId, budgetPaise: number) {
  const result = await WeddingModel.updateOne({ _id: weddingId, status: "ACTIVE" }, { $set: { budgetPaise } });
  if (!result.matchedCount) throw weddingNotFound();
  return budgetPaise;
}

export async function addWeddingExpense(weddingId: Types.ObjectId, details: ExpenseDetails) {
  return toExpense(await WeddingExpenseModel.create({ weddingId, ...details }));
}

export async function editWeddingExpense(weddingId: Types.ObjectId, expenseId: string, details: ExpenseDetails) {
  const expense = await WeddingExpenseModel.findOneAndUpdate(
    { weddingId, _id: expenseId }, { $set: details }, { new: true, runValidators: true },
  ).lean();
  if (!expense) throw expenseNotFound();
  return toExpense(expense);
}

export async function deleteWeddingExpense(weddingId: Types.ObjectId, expenseId: string) {
  const result = await WeddingExpenseModel.deleteOne({ weddingId, _id: expenseId });
  if (!result.deletedCount) throw expenseNotFound();
}
