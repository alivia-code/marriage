"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import styles from "@/modules/dashboard/styles/dashboard.module.css";
import { workspaceInvitationReturnPath } from "../workspace-invitation-return";
import { RecoveryCodeCard } from "./recovery-code-card";

export function AuthForm({ mode, googleEnabled, linkGoogle = false, initialReturnTo }: {
  mode: "login" | "register"; googleEnabled: boolean; linkGoogle?: boolean; initialReturnTo?: string;
}) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmationError, setConfirmationError] = useState("");
  const [returnTo, setReturnTo] = useState(initialReturnTo ?? "");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [recovery, setRecovery] = useState<{ code: string; target: string } | null>(null);
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const authError = query.get("auth_error");
    if (authError) setError(authError);
    setReturnTo(initialReturnTo ?? workspaceInvitationReturnPath(query.get("return_to")));
    setReady(true);
  }, [initialReturnTo]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError("");
    setConfirmationError("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const payload = mode === "login"
      ? { identifier: String(form.get("identifier")), password: String(form.get("password")), ...(linkGoogle ? { linkGoogle: true } : {}) }
      : { fullName: String(form.get("fullName")), phoneNumber: String(form.get("phoneNumber")), email: String(form.get("email") ?? ""), password: String(form.get("password")), confirmPassword: String(form.get("confirmPassword")) };
    try {
      const response = await fetch(`/api/v1/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(20_000),
      });
      const contentType = response.headers.get("content-type") ?? "";
      if (!contentType.includes("application/json")) {
        throw new Error(response.ok ? "The server returned an unexpected response. Please try again." : `We couldn't ${mode === "login" ? "sign you in" : "create your account"} right now. Please try again.`);
      }
      const result = await response.json() as {
        success: boolean;
        message?: string;
        data?: { returnTo?: string; recoveryCode?: string };
        errors?: { fieldErrors?: { confirmPassword?: string[] } };
      };
      const passwordMismatch = result.errors?.fieldErrors?.confirmPassword?.[0];
      if (mode === "register" && response.status === 422 && passwordMismatch) {
        setConfirmationError(passwordMismatch);
        formElement.querySelector<HTMLInputElement>("[name=confirmPassword]")?.focus();
        return;
      }
      if (!response.ok || !result.success) throw new Error(result.message ?? "Unable to continue. Please check your details.");
      const nextPath = linkGoogle ? result.data?.returnTo ?? "" : returnTo;
      const target = workspaceInvitationReturnPath(nextPath) || "/dashboard";
      if (result.data?.recoveryCode) {
        setRecovery({ code: result.data.recoveryCode, target });
        return;
      }
      router.replace(target);
      router.refresh();
    } catch (reason) {
      setError(reason instanceof DOMException && reason.name === "TimeoutError"
        ? "This is taking longer than expected. Please try again."
        : reason instanceof Error ? reason.message : "A network error occurred. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (recovery) return <RecoveryCodeCard code={recovery.code} onDone={() => window.location.replace(recovery.target)} />;

  return (
    <main className={styles.authPage}>
      <section className={styles.authCard} aria-labelledby="auth-title">
        <Link className={styles.authClose} href="/" aria-label="Close and return to the homepage">×</Link>
        <p className={styles.kicker}>Make My Marriage</p>
        <h1 id="auth-title">{linkGoogle ? "Link your Google account" : mode === "login" ? "Welcome Back" : "Start Your Journey"}</h1>
        <p>{linkGoogle
          ? "Enter the password for your existing Make My Marriage account to confirm you own it and link Google sign-in."
          : mode === "login" ? "Sign in to continue planning your celebration." : "Create your account and bring your wedding plans together."}</p>
        <form className={styles.form} method="post" onSubmit={submit} onChange={(event) => {
          if (event.target instanceof HTMLInputElement && ["password", "confirmPassword"].includes(event.target.name)) setConfirmationError("");
        }}>
          {mode === "register" && <>
            <label>Full name<input name="fullName" autoComplete="name" required maxLength={120} /></label>
            <label>Mobile number<input name="phoneNumber" type="tel" autoComplete="tel" placeholder="+919876543210" required pattern="\+[1-9][0-9]{7,14}" /></label>
            <label>Email {!returnTo && <span className={styles.optional}>(optional)</span>}<input name="email" type="email" autoComplete="email" maxLength={254} required={Boolean(returnTo)} /></label>
          </>}
          {mode === "login" && <label>Email or mobile number<input name="identifier" autoComplete="username" required /></label>}
          <label>Password<input name="password" type={showPassword ? "text" : "password"} autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={mode === "login" ? 1 : 12} maxLength={128} required /><button className={styles.secondary} type="button" aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? "Hide password" : "Show password"}</button></label>
          {mode === "register" && <div>
            <label>Confirm password<input name="confirmPassword" type={showConfirmation ? "text" : "password"} autoComplete="new-password" minLength={12} maxLength={128} required aria-invalid={confirmationError ? true : undefined} aria-describedby={confirmationError ? "confirmation-error" : undefined} /></label>
            {confirmationError && <p className={styles.error} role="alert" id="confirmation-error">{confirmationError}</p>}
            <button className={styles.secondary} type="button" aria-pressed={showConfirmation} onClick={() => setShowConfirmation((visible) => !visible)}>{showConfirmation ? "Hide confirmation" : "Show confirmation"}</button>
          </div>}
          {error && <p className={styles.error} role="alert">{error}</p>}
          <button className={styles.primary} disabled={!ready || busy} type="submit">{busy ? "Please wait…" : linkGoogle ? "Link Google and sign in" : mode === "login" ? "Sign in" : "Create account"}</button>
        </form>
        {googleEnabled && !linkGoogle && <p className={styles.authSwitch}><a href={`/api/v1/auth/google/start${returnTo ? `?return_to=${encodeURIComponent(returnTo)}` : ""}`}>Continue with Google</a></p>}
        {mode === "login" && <p className={styles.authSwitch}><a href={`/forgot-password${returnTo ? `?return_to=${encodeURIComponent(returnTo)}` : ""}`}>Forgot password?</a></p>}
        <p className={styles.authSwitch}>{linkGoogle
          ? <a href={`/login${returnTo ? `?return_to=${encodeURIComponent(returnTo)}` : ""}`}>Sign in without linking Google</a>
          : mode === "login" ? <>New here? <a href={`/register${returnTo ? `?return_to=${encodeURIComponent(returnTo)}` : ""}`}>Create an account</a></> : <>Already have an account? <a href={`/login${returnTo ? `?return_to=${encodeURIComponent(returnTo)}` : ""}`}>Sign in</a></>}</p>
      </section>
    </main>
  );
}
