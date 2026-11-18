"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import styles from "../styles/dashboard.module.css";

type Invitation = { _id: string; invitedEmail: string; status: "PENDING" | "ACCEPTED" | "REVOKED" | "EXPIRED"; expiresAt: string; createdAt: string };
type Api<T> = { success: boolean; message?: string; data?: T };

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, headers: { ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers } });
  const result = await response.json() as Api<T>;
  if (!response.ok || !result.success || !result.data) throw new Error(result.message ?? "Partner access request failed.");
  return result.data;
}

export function PartnerAdminManager({ weddingId }: { weddingId: string }) {
  const base = `/api/v1/weddings/${weddingId}/admin-invitations`;
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [inviteUrl, setInviteUrl] = useState("");
  const [busy, setBusy] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setBusy(true); setError("");
    try { const data = await request<{ invitations: Invitation[] }>(base); setInvitations(data.invitations); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Partner invitations could not be loaded."); }
    finally { setBusy(false); }
  }, [base]);
  useEffect(() => { void load(); }, [load]);

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setMessage(""); setInviteUrl("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      const result = await request<{ invitationUrl: string; emailSent: boolean; emailFailed: boolean }>(base, { method: "POST", body: JSON.stringify({ email: String(form.get("email")) }) });
      setInviteUrl(result.invitationUrl);
      setMessage(result.emailSent ? "A seven-day invitation was emailed to your partner." : result.emailFailed ? "Email delivery failed. Copy and share this one-time link securely." : "Invitation created. Copy and share this one-time link securely.");
      formElement.reset();
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Partner invitation could not be created."); }
    finally { setSaving(false); }
  }

  async function revoke(invitationId: string) {
    setSaving(true); setError(""); setMessage("");
    try { await request(`${base}/${invitationId}/revoke`, { method: "POST" }); setMessage("Partner invitation revoked."); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Invitation could not be revoked."); }
    finally { setSaving(false); }
  }

  async function copyLink() {
    try { await navigator.clipboard.writeText(inviteUrl); setMessage("Partner invitation link copied."); }
    catch { setError("Clipboard access is unavailable. Select and copy the link manually."); }
  }

  return <section className={styles.panel} aria-labelledby="partner-admin-title">
    <h2 id="partner-admin-title">Partner Admin access</h2>
    <p>Invite your partner using the email address they will use to sign in. The link expires in seven days and can be revoked before acceptance.</p>
    {error && <p className={styles.error} role="alert">{error}</p>}{message && <p className={styles.success} role="status">{message}</p>}
    {inviteUrl && <div className={styles.notice}><label>One-time partner invitation link<input readOnly value={inviteUrl} /></label><div className={styles.actions}><button className={styles.secondary} type="button" onClick={() => void copyLink()}>Copy link</button></div></div>}
    <form className={styles.editorForm} onSubmit={invite}>
      <label>Partner sign-in email<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
      <button className={styles.secondary} disabled={saving} type="submit">{saving ? "Sending…" : "Invite partner as Admin"}</button>
    </form>
    <h3>Partner invitations</h3>
    {busy ? <p role="status">Loading invitations…</p> : invitations.length ? <ul>{invitations.map((item) => <li key={item._id}>{item.invitedEmail} · {item.status} · expires {new Date(item.expiresAt).toLocaleDateString()} {item.status === "PENDING" && <button className={styles.danger} disabled={saving} type="button" onClick={() => void revoke(item._id)}>Revoke</button>}</li>)}</ul> : <p>No partner invitations yet.</p>}
  </section>;
}
