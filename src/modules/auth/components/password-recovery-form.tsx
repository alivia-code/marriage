"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import styles from "@/modules/dashboard/styles/dashboard.module.css";
import { workspaceInvitationReturnPath } from "../workspace-invitation-return";

export function PasswordRecoveryForm({ token, returnTo }: { token?: string; returnTo: string }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  useEffect(() => setReady(true), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || busy) return;
    setBusy(true); setError(""); setMessage("");
    const form = new FormData(event.currentTarget);
    const payload = token
      ? { token, password: String(form.get("password")), confirmPassword: String(form.get("confirmPassword")), returnTo }
      : { identifier: String(form.get("identifier")), returnTo };
    try {
      const response = await fetch(token ? "/api/v1/auth/password/reset" : "/api/v1/auth/password/forgot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json() as { success: boolean; message?: string; data?: { returnTo?: string } };
      if (!response.ok || !result.success) throw new Error(result.message ?? "Password recovery could not be completed.");
      if (token) {
        setMessage("Password reset successfully. Taking you to the next step…");
        router.replace(workspaceInvitationReturnPath(result.data?.returnTo) || "/dashboard");
        router.refresh();
      }
      else setMessage(result.message ?? "If an active account uses that email and email delivery succeeds, reset instructions will be sent.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Password recovery could not be completed."); }
    finally { setBusy(false); }
  }

  return <main className={styles.authPage}><section className={styles.authCard}>
    <p className={styles.kicker}>Make My Marriage</p>
    <h1>{token ? "Choose a new password" : "Reset your password"}</h1>
    <p>{token ? "Choose a strong password with at least 12 characters." : "Enter the email address or mobile number on your account. Email reset links expire after 30 minutes."}</p>
    <form className={styles.form} method="post" onSubmit={submit}>
      {token ? <><label>New password<input name="password" type={showPassword ? "text" : "password"} autoComplete="new-password" minLength={12} maxLength={128} required /><button className={styles.secondary} type="button" aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? "Hide password" : "Show password"}</button></label><label>Confirm new password<input name="confirmPassword" type={showConfirmation ? "text" : "password"} autoComplete="new-password" minLength={12} maxLength={128} required /><button className={styles.secondary} type="button" aria-pressed={showConfirmation} onClick={() => setShowConfirmation((visible) => !visible)}>{showConfirmation ? "Hide confirmation" : "Show confirmation"}</button></label></> : <label>Email or mobile number<input name="identifier" autoComplete="username" maxLength={254} required /></label>}
      {error && <p className={styles.error} role="alert">{error}</p>}{message && <p className={styles.success} role="status">{message}</p>}
      <button className={styles.primary} disabled={!ready || busy} type="submit">{busy ? "Please wait…" : token ? "Reset password" : "Send reset instructions"}</button>
    </form>
    <p className={styles.authSwitch}><a href={`/login${returnTo ? `?return_to=${encodeURIComponent(returnTo)}` : ""}`}>Return to sign in</a></p>
  </section></main>;
}
