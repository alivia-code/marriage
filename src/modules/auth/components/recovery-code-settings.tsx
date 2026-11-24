"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import styles from "@/modules/dashboard/styles/dashboard.module.css";
import { RecoveryCodeCard } from "./recovery-code-card";

export function RecoveryCodeSettings() {
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [code, setCode] = useState("");
  useEffect(() => setReady(true), []);

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || saving) return;
    const form = event.currentTarget;
    setError("");
    setSaving(true);
    try {
      const response = await fetch("/api/v1/auth/recovery-code", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: new FormData(form).get("password") }),
      });
      const result = await response.json() as { success: boolean; message?: string; data?: { recoveryCode: string } };
      if (!response.ok || !result.success || !result.data?.recoveryCode) throw new Error(result.message || "Could not generate a recovery code.");
      form.reset();
      setCode(result.data.recoveryCode);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not generate a recovery code."); }
    finally { setSaving(false); }
  }

  if (code) return <RecoveryCodeCard code={code} onDone={() => setCode("")} />;

  return <main className={styles.authPage}><section className={styles.authCard}>
    <h1>Recovery code</h1>
    <p>Confirm your password to generate a new code for password recovery. Any previous code will stop working.</p>
    <form className={styles.form} method="post" onSubmit={(event) => void generate(event)}>
      <label>Current password<input name="password" type="password" autoComplete="current-password" maxLength={128} required /></label>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <button className={styles.primary} type="submit" disabled={!ready || saving}>{saving ? "Generating…" : "Generate recovery code"}</button>
    </form>
    <p className={styles.authSwitch}><Link href="/dashboard">Back to the workspace</Link></p>
  </section></main>;
}
