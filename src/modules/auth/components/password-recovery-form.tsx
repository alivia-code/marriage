"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import styles from "@/modules/dashboard/styles/dashboard.module.css";
import { workspaceInvitationReturnPath } from "../workspace-invitation-return";
import { RecoveryCodeCard } from "./recovery-code-card";

export function PasswordRecoveryForm({ token, returnTo }: { token?: string; returnTo: string }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [useCode, setUseCode] = useState(false);
  const [recovery, setRecovery] = useState<{ code: string; target: string } | null>(null);
  const needsPassword = Boolean(token || useCode);
  useEffect(() => setReady(true), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || busy) return;
    setBusy(true); setError(""); setMessage("");
    const form = new FormData(event.currentTarget);
    const payload = needsPassword
      ? {
        ...(token ? { token } : { phoneNumber: String(form.get("phoneNumber")), recoveryCode: String(form.get("recoveryCode")) }),
        password: String(form.get("password")), confirmPassword: String(form.get("confirmPassword")), returnTo,
      }
      : { identifier: String(form.get("identifier")), returnTo };
    try {
      const response = await fetch(needsPassword ? "/api/v1/auth/password/reset" : "/api/v1/auth/password/forgot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json() as { success: boolean; message?: string; data?: { returnTo?: string; recoveryCode?: string } };
      if (!response.ok || !result.success) throw new Error(result.message ?? "Password recovery could not be completed.");
      if (needsPassword) {
        const target = workspaceInvitationReturnPath(result.data?.returnTo) || "/dashboard";
        if (result.data?.recoveryCode) {
          setRecovery({ code: result.data.recoveryCode, target });
          return;
        }
        setMessage("Password reset successfully. Taking you to the next step…");
        router.replace(target);
        router.refresh();
      }
      else setMessage(result.message ?? "If an active account uses that email and email delivery succeeds, reset instructions will be sent.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Password recovery could not be completed."); }
    finally { setBusy(false); }
  }

  if (recovery) return <RecoveryCodeCard code={recovery.code} onDone={() => window.location.replace(recovery.target)} />;

  return <main className={styles.authPage}><section className={styles.authCard}>
    <p className={styles.kicker}>Make My Marriage</p>
    <h1>{token ? "Choose a new password" : "Reset your password"}</h1>
    <p>{useCode ? "Enter your mobile number and the recovery code you saved." : token ? "Choose a strong password with at least 12 characters." : "Enter your account email. Reset links expire after 30 minutes."}</p>
    <form className={styles.form} key={useCode ? "code" : "email"} method="post" onSubmit={submit}>
      {useCode && <>
        <label>Mobile number<input name="phoneNumber" autoComplete="tel" type="tel" placeholder="+919876543210" pattern="\+[1-9][0-9]{7,14}" required /></label>
        <label>Recovery code<input name="recoveryCode" type="password" autoComplete="off" maxLength={64} required /></label>
      </>}
      {needsPassword ? <><label>New password<input name="password" type={showPassword ? "text" : "password"} autoComplete="new-password" minLength={12} maxLength={128} required /><button className={styles.secondary} type="button" aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? "Hide password" : "Show password"}</button></label><label>Confirm new password<input name="confirmPassword" type={showConfirmation ? "text" : "password"} autoComplete="new-password" minLength={12} maxLength={128} required /><button className={styles.secondary} type="button" aria-pressed={showConfirmation} onClick={() => setShowConfirmation((visible) => !visible)}>{showConfirmation ? "Hide confirmation" : "Show confirmation"}</button></label></> : <label>Email<input name="identifier" type="email" autoComplete="email" maxLength={254} required /></label>}
      {error && <p className={styles.error} role="alert">{error}</p>}{message && <p className={styles.success} role="status">{message}</p>}
      <button className={styles.primary} disabled={!ready || busy} type="submit">{busy ? "Please wait…" : needsPassword ? "Reset password" : "Send reset instructions"}</button>
    </form>
    {!token && <p className={styles.authSwitch}><button className={styles.secondary} disabled={busy} type="button" onClick={() => {
      setUseCode(!useCode);
      setError("");
      setMessage("");
      setShowPassword(false);
      setShowConfirmation(false);
    }}>{useCode ? "Use email instead" : "Use a recovery code"}</button></p>}
    <p className={styles.authSwitch}><a href={`/login${returnTo ? `?return_to=${encodeURIComponent(returnTo)}` : ""}`}>Return to sign in</a></p>
  </section></main>;
}
