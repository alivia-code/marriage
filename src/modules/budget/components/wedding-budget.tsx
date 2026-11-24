"use client";

import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from "react";
import { workspaceApi } from "@/modules/dashboard/workspace-api";
import { MAX_AMOUNT_PAISE, type BudgetOverview, type WeddingExpense } from "../budget-schema";
import { formatRupees, parseRupees, summarizeBudget } from "../money";
import styles from "./wedding-budget.module.css";

type Editor = { kind: "budget"; amount: string }
  | { kind: "expense"; id?: string; name: string; amount: string; category: string; paid: boolean };

const amountInput = (paise: number) => String(paise / 100);
const errorMessage = (error: unknown) => error instanceof Error ? error.message : "Something went wrong. Please try again.";

export function WeddingBudget({ weddingId }: { weddingId: string }) {
  const endpoint = `/api/v1/weddings/${weddingId}/budget`;
  const [overview, setOverview] = useState<BudgetOverview | null>(null);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WeddingExpense | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const firstField = useRef<HTMLInputElement>(null);
  const cancelDelete = useRef<HTMLButtonElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const activeDialog = editor?.kind ?? (deleteTarget ? "delete" : null);

  useEffect(() => {
    const controller = new AbortController();
    workspaceApi<BudgetOverview>(endpoint, { signal: controller.signal }).then((data) => {
      if (!controller.signal.aborted) setOverview(data);
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted) setLoadError(errorMessage(cause));
    });
    return () => controller.abort();
  }, [endpoint, attempt]);

  useEffect(() => {
    if (activeDialog === "delete") cancelDelete.current?.focus();
    else if (activeDialog) firstField.current?.focus();
  }, [activeDialog]);

  function begin(event: MouseEvent<HTMLButtonElement>) {
    opener.current = event.currentTarget;
    setError("");
    setMessage("");
  }

  function openExpense(event: MouseEvent<HTMLButtonElement>, expense?: WeddingExpense) {
    begin(event);
    setEditor({ kind: "expense", id: expense?.id, name: expense?.name ?? "",
      amount: expense ? amountInput(expense.amountPaise) : "", category: expense?.category ?? "", paid: expense?.paid ?? false });
  }

  function close() {
    setEditor(null);
    setDeleteTarget(null);
    setError("");
    requestAnimationFrame(() => (opener.current?.isConnected ? opener.current : addButton.current)?.focus());
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || busy) return;
    const paise = parseRupees(editor.amount);
    if (paise === null || paise > MAX_AMOUNT_PAISE || (editor.kind === "expense" && paise === 0)) {
      setError(editor.kind === "budget"
        ? "Enter a budget from ₹0 to ₹1,00,00,00,000, with up to two decimal places."
        : "Enter an amount above ₹0 and up to ₹1,00,00,00,000, with up to two decimal places.");
      event.currentTarget.querySelector<HTMLInputElement>("[name=amount]")?.focus();
      return;
    }
    if (editor.kind === "expense" && !editor.name.trim()) {
      setError("Enter an expense name.");
      firstField.current?.focus();
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (editor.kind === "budget") {
        const { budgetPaise } = await workspaceApi<{ budgetPaise: number }>(endpoint, {
          method: "PUT", body: JSON.stringify({ budgetPaise: paise }),
        });
        setOverview((current) => current && { ...current, budgetPaise });
        setMessage("Budget saved.");
      } else {
        const { id, name, category, paid } = editor;
        const { expense } = await workspaceApi<{ expense: WeddingExpense }>(
          `${endpoint}/expenses${id ? `/${id}` : ""}`, {
            method: id ? "PUT" : "POST", body: JSON.stringify({ name, category, paid, amountPaise: paise }),
          },
        );
        setOverview((current) => current && { ...current, expenses: id
          ? current.expenses.map((item) => item.id === id ? expense : item) : [expense, ...current.expenses] });
        setMessage(id ? "Expense updated." : "Expense added.");
      }
      close();
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setBusy(false); }
  }

  async function remove(expense: WeddingExpense) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await workspaceApi(`${endpoint}/expenses/${expense.id}`, { method: "DELETE" });
      setOverview((current) => current && { ...current, expenses: current.expenses.filter((item) => item.id !== expense.id) });
      setMessage("Expense deleted.");
      close();
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setBusy(false); }
  }

  const summary = overview && summarizeBudget(overview.budgetPaise, overview.expenses);
  const overBudget = summary?.remaining != null && summary.remaining < 0;
  const budgetLabel = overview?.budgetPaise == null ? "Set budget" : "Edit budget";

  return <section className={styles.tracker} aria-labelledby="budget-title">
    <header>
      <h1 id="budget-title">Budget &amp; Expenses</h1>
      <p>See what you’ve planned to spend and what’s already paid.</p>
    </header>
    {!overview && (loadError ? <div className={styles.card}>
      <p role="alert" className={styles.error}>{loadError}</p>
      <button type="button" onClick={() => { setLoadError(""); setAttempt((current) => current + 1); }}>Try again</button>
    </div> : <p role="status">Loading your budget…</p>)}
    {overview && summary && <>
      <dl className={styles.summary} aria-label="Budget summary">
        <div><dt>Total budget</dt><dd>{overview.budgetPaise === null ? "Not set" : formatRupees(overview.budgetPaise)}</dd></div>
        <div><dt>Recorded expenses</dt><dd>{formatRupees(summary.recorded)}</dd></div>
        <div><dt>Paid amount</dt><dd>{formatRupees(summary.paid)}</dd></div>
        <div data-over-budget={overBudget}><dt>Remaining budget</dt><dd>{summary.remaining === null ? "Not set" : formatRupees(summary.remaining)}</dd>
          {overBudget && <small>Over budget</small>}</div>
      </dl>
      <p className={styles.note}>Remaining budget subtracts all recorded expenses, including unpaid ones.</p>
      <div className={styles.actions}>
        <button type="button" disabled={!!activeDialog} onClick={(event) => {
          begin(event);
          setEditor({ kind: "budget", amount: overview.budgetPaise === null ? "" : amountInput(overview.budgetPaise) });
        }}>{budgetLabel}</button>
        <button ref={addButton} className={styles.primary} type="button" disabled={!!activeDialog} onClick={openExpense}>Add expense</button>
      </div>
      {editor && <form className={styles.card} aria-labelledby="budget-form-title" onSubmit={save}>
        <h2 id="budget-form-title">{editor.kind === "budget" ? budgetLabel : editor.id ? "Edit expense" : "Add an expense"}</h2>
        <fieldset className={styles.fields} aria-label="Details" disabled={busy}>
          {editor.kind === "expense" && <label>Expense name
            <input ref={firstField} required name="name" maxLength={120} value={editor.name}
              onChange={(event) => { setEditor({ ...editor, name: event.target.value }); setError(""); }} />
          </label>}
          <label>{editor.kind === "budget" ? "Total budget (₹)" : "Amount (₹)"}
            <input ref={editor.kind === "budget" ? firstField : undefined} required name="amount" inputMode="decimal"
              maxLength={13} value={editor.amount}
              onChange={(event) => { setEditor({ ...editor, amount: event.target.value }); setError(""); }} />
          </label>
          {editor.kind === "expense" && <>
            <label>Category (optional)
              <input name="category" maxLength={80} value={editor.category}
                onChange={(event) => setEditor({ ...editor, category: event.target.value })} />
            </label>
            <label>Payment status
              <select name="paid" value={String(editor.paid)} onChange={(event) => setEditor({ ...editor, paid: event.target.value === "true" })}>
                <option value="false">Unpaid</option><option value="true">Paid</option>
              </select>
            </label>
          </>}
        </fieldset>
        {error && <p role="alert" className={styles.error}>{error}</p>}
        <div className={styles.actions}>
          <button className={styles.primary} type="submit" disabled={busy}>{busy ? "Saving…" : editor.kind === "budget" ? "Save budget" : "Save expense"}</button>
          <button type="button" disabled={busy} onClick={close}>Cancel</button>
        </div>
      </form>}

      <div role="status" className={message ? styles.feedback : undefined}>{message}</div>
      <h2>Expenses</h2>
      {overview.expenses.length ? <ul className={styles.list}>
        {overview.expenses.map((expense) => <li className={styles.card} key={expense.id}>
          <div className={styles.expenseHeading}>
            <h3>{expense.name}</h3><strong>{formatRupees(expense.amountPaise)}</strong>
          </div>
          <p><span className={styles.badge} data-paid={expense.paid}>{expense.paid ? "Paid" : "Unpaid"}</span>
            {expense.category && <span className={styles.category}>{expense.category}</span>}</p>
          <div className={styles.actions}>
            <button type="button" aria-label={`Edit: ${expense.name}`} disabled={!!activeDialog}
              onClick={(event) => openExpense(event, expense)}>Edit</button>
            <button type="button" aria-label={`Delete: ${expense.name}`} aria-expanded={deleteTarget?.id === expense.id} disabled={!!activeDialog}
              onClick={(event) => { begin(event); setDeleteTarget(expense); }}>Delete</button>
          </div>
          {deleteTarget?.id === expense.id && <div className={styles.confirm}>
            <p>Delete “{expense.name}” from your expenses?</p>
            {error && <p role="alert" className={styles.error}>{error}</p>}
            <div className={styles.actions}>
              <button ref={cancelDelete} type="button" disabled={busy} onClick={close}>Cancel</button>
              <button className={styles.primary} type="button" disabled={busy} onClick={() => void remove(expense)}>
                {busy ? "Deleting…" : "Yes, delete expense"}
              </button>
            </div>
          </div>}
        </li>)}
      </ul> : <p className={styles.card}>No expenses yet. Choose <strong>Add expense</strong> to get started.</p>}
    </>}
  </section>;
}
