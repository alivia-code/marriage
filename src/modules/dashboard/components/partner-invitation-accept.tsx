"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { memberRoleLabel, type MemberRole } from "@/modules/members/roles";
import { workspaceApi } from "../workspace-api";
import styles from "../styles/dashboard.module.css";

type AccountState = "signed-out" | "mismatch" | "unverified" | "incomplete" | "ready";
type Action = "accept" | "decline" | "switch";

export function PartnerInvitationAccept({ token, weddingTitle, role, accountState }: {
  token: string; weddingTitle: string; role: MemberRole; accountState: AccountState;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<Action | null>(null);
  const [error, setError] = useState("");
  const [decision, setDecision] = useState<"accepted" | "declined" | null>(null);
  const returnTo = encodeURIComponent("/wedding-admin-invitation/" + token);
  const label = memberRoleLabel[role];

  async function respond(action: Action) {
    if (busy) return;
    if (action === "decline" && !window.confirm("Decline this invitation? You will need a new link if you change your mind.")) return;
    setBusy(action);
    setError("");
    try {
      if (action === "switch") {
        await workspaceApi("/api/v1/auth/logout", { method: "POST" });
        window.location.assign("/login?return_to=" + returnTo);
        return;
      }
      await workspaceApi(`/api/v1/wedding-admin-invitations/${token}/${action}`, { method: "POST" });
      if (action === "accept") {
        setDecision("accepted");
        router.replace("/dashboard");
      } else {
        setDecision("declined");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not continue. Please try again.");
      setBusy(null);
    }
  }

  return <main className={styles.authPage}>
    <section className={styles.authCard} aria-labelledby="member-invitation-title">
      <p className={styles.kicker}>Workspace invitation</p>
      <h1 id="member-invitation-title">Join {weddingTitle}</h1>
      <p>You have been invited as <strong>{label}</strong>. {role === "ADMIN"
        ? "Admins manage the wedding and its members."
        : "Managers help plan events, manage guests, and track RSVPs."}</p>
      {!decision && (accountState === "mismatch"
        ? <p className={styles.notice}>You are signed in with a different email. Switch accounts to respond.</p>
        : accountState === "signed-out" && <p>Sign in or sign up with the invited email to accept or decline.</p>)}
      {error && <p className={styles.error} role="alert">{error}</p>}
      {accountState === "unverified" && <p className={styles.notice}>Confirm ownership of the invited email using a password reset link. You’ll return here after choosing a new password.</p>}
      {decision === "accepted" ? <p role="status">Invitation accepted. Opening your workspace…</p>
        : decision === "declined" ? <>
          <p className={styles.success} role="status">Invitation declined. You’ll need a new invitation if you decide to join later.</p>
          <a className={styles.secondary} href="/dashboard">Go to dashboard</a>
        </>
        : <div className={styles.actions}>
          {accountState === "signed-out" && <>
            <a className={styles.primary} href={"/login?return_to=" + returnTo}>Sign In</a>
            <a className={styles.secondary} href={"/register?return_to=" + returnTo}>Sign Up</a>
          </>}
          {accountState === "mismatch" && <button className={styles.primary} type="button" disabled={Boolean(busy)} onClick={() => void respond("switch")}>
            {busy === "switch" ? "Switching…" : "Switch account"}
          </button>}
          {accountState === "unverified" && <a className={styles.primary} href={"/forgot-password?return_to=" + returnTo}>Verify email</a>}
          {accountState === "ready" && <button className={styles.primary} type="button" disabled={Boolean(busy)} onClick={() => void respond("accept")}>
            {busy === "accept" ? "Accepting…" : "Accept Invitation"}
          </button>}
          {accountState === "incomplete" && !busy && <a className={styles.primary} href={"/complete-profile?return_to=" + returnTo}>Complete profile to accept</a>}
          {(accountState === "ready" || accountState === "incomplete") && <button className={styles.secondary} type="button" disabled={Boolean(busy)} onClick={() => void respond("decline")}>
            {busy === "decline" ? "Declining…" : "Decline Invitation"}
          </button>}
        </div>}
    </section>
  </main>;
}
