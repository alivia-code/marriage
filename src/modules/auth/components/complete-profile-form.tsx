"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import styles from "@/modules/dashboard/styles/dashboard.module.css";

const safeReturnTo = (value: string) => /^\/wedding-admin-invitation\/[A-Za-z0-9_-]{43}$/.test(value) ? value : "/dashboard";

export function CompleteProfileForm() {
  const router = useRouter();
  const [returnTo, setReturnTo] = useState("/dashboard");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { setReturnTo(safeReturnTo(new URLSearchParams(window.location.search).get("return_to") ?? "")); }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/v1/auth/profile/phone", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phoneNumber: String(form.get("phoneNumber")) }) });
      const result = await response.json() as { success: boolean; message?: string };
      if (!response.ok || !result.success) throw new Error(result.message ?? "Phone number could not be saved.");
      router.replace(returnTo); router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Phone number could not be saved."); }
    finally { setBusy(false); }
  }

  async function logout() {
    setBusy(true);
    try { await fetch("/api/v1/auth/logout", { method: "POST" }); router.replace("/login"); router.refresh(); }
    finally { setBusy(false); }
  }

  return <main className={styles.authPage}><section className={styles.authCard}>
    <p className={styles.kicker}>Complete your account</p>
    <h1>Add your mobile number</h1>
    <p>A unique phone number is required for your wedding account. Enter it in international format, for example +919876543210.</p>
    <form className={styles.form} onSubmit={submit}>
      <label>Mobile number<input name="phoneNumber" type="tel" autoComplete="tel" placeholder="+919876543210" pattern="\+[1-9][0-9]{7,14}" required /></label>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <button className={styles.primary} type="submit" disabled={busy}>{busy ? "Saving…" : "Save mobile number"}</button>
    </form>
    <p className={styles.authSwitch}><button className={styles.secondary} type="button" disabled={busy} onClick={() => void logout()}>Sign out</button></p>
  </section></main>;
}
