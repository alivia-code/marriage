import { z } from "zod";

// Store money in paise so calculations never use fractional rupees.
export const MAX_AMOUNT_PAISE = 100_000_000_000;
const paise = z.int().min(0).max(MAX_AMOUNT_PAISE);

export const budgetSchema = z.object({ budgetPaise: paise }).strict();
export const expenseSchema = z.object({
  name: z.string().trim().min(1, "Enter an expense name.").max(120),
  amountPaise: paise.min(1),
  category: z.string().trim().max(80).default(""),
  paid: z.boolean(),
}).strict();

export type ExpenseDetails = z.infer<typeof expenseSchema>;
export type WeddingExpense = ExpenseDetails & { id: string };
export type BudgetOverview = { budgetPaise: number | null; expenses: WeddingExpense[] };
