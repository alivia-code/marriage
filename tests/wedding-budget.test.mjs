import assert from "node:assert/strict";
import test from "node:test";
import { formatRupees, parseRupees, summarizeBudget } from "../src/modules/budget/money.ts";

test("remaining budget subtracts every expense and marking one paid only changes the paid total", () => {
  const expenses = [{ amountPaise: 10025, paid: true }, { amountPaise: 20050, paid: false }];
  const summary = summarizeBudget(50000, expenses);
  assert.deepEqual(summary, { recorded: 30075n, paid: 10025n, remaining: 19925n });
  assert.deepEqual(summarizeBudget(50000, expenses.map((expense) => ({ ...expense, paid: true }))), {
    ...summary, paid: 30075n,
  });
});

test("budget totals distinguish an unset budget and a negative remaining balance", () => {
  const expenses = [{ amountPaise: 1, paid: false }];
  assert.equal(summarizeBudget(null, expenses).remaining, null);
  assert.equal(formatRupees(summarizeBudget(0, expenses).remaining), "−₹0.01");
});

test("rupee entry and display retain paise and reject malformed amounts", () => {
  assert.equal(parseRupees("200000.05"), 20000005);
  assert.equal(formatRupees(20000005), "₹2,00,000.05");
  assert.equal(parseRupees("1.2"), 120);
  assert.equal(parseRupees("1.234"), null);
  assert.equal(parseRupees("1e3"), null);
  assert.equal(parseRupees("-10"), null);
});
