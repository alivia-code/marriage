"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import styles from "../styles/dashboard.module.css";

export function PartnerInvitationAccept({ token, email, weddingTitle, authenticated, completeProfileNeeded }: { token: string; email: string; weddingTitle: string; authenticated: boolean; completeProfileNeeded: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [accepted, setAccepted] = useState(false);

  async function accept() {
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/v1/wedding-admin-invitations/${token}/accept`, { method: "POST" });
      const result = await response.json() as { success: boolean; message?: string };
      if (!response.ok || !result.success) throw new Error(result.message ?? "Invitation could not be accepted.");
      setAccepted(true);
      router.replace("/dashboard"); router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Invitation could not be accepted."); }
    finally { setBusy(false); }
  }

  const returnTo = `/wedding-admin-invitation/${token}`;
  return <main className={styles.authPage}><section className={styles.authCard}>
    <p className={styles.kicker}>Partner invitation</p><h1>Manage {weddingTitle} together</h1>
    <p>This invitation grants equal Admin access to the wedding workspace and expires after seven days.</p>
    <p>Invited email: <strong>{email}</strong></p>
    {error && <p className={styles.error} role="alert">{error}</p>}
    {accepted ? <p role="status">Invitation accepted. Opening your workspace…</p> : authenticated && completeProfileNeeded
      ? <a className={styles.primary} href={"/complete-profile?return_to=" + encodeURIComponent(returnTo)}>Complete your account to accept</a>
      : authenticated
      ? <button className={styles.primary} type="button" disabled={busy} onClick={() => void accept()}>{busy ? "Accepting…" : "Accept and join as Admin"}</button>
      : <div className={styles.actions}><a className={styles.primary} href={`/login?return_to=${encodeURIComponent(returnTo)}`}>Sign in with the invited email</a><a className={styles.secondary} href={`/register?return_to=${encodeURIComponent(returnTo)}`}>Create an account</a></div>}
  </section></main>;
}
