const paisePerRupee = BigInt(100);
const rupees = new Intl.NumberFormat("en-IN");

export function parseRupees(input: string): number | null {
  const value = input.trim();
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

export function formatRupees(paise: number | bigint) {
  const total = BigInt(paise);
  const negative = total < 0;
  const absolute = negative ? -total : total;
  const remainder = absolute % paisePerRupee;
  const fraction = remainder ? `.${String(remainder).padStart(2, "0")}` : "";
  return `${negative ? "−" : ""}₹${rupees.format(absolute / paisePerRupee)}${fraction}`;
}

export function summarizeBudget(budgetPaise: number | null, expenses: readonly { amountPaise: number; paid: boolean }[]) {
  let recorded = BigInt(0);
  let paid = BigInt(0);
  for (const expense of expenses) {
    const amount = BigInt(expense.amountPaise);
    recorded += amount;
    if (expense.paid) paid += amount;
  }
  return { recorded, paid, remaining: budgetPaise === null ? null : BigInt(budgetPaise) - recorded };
}
