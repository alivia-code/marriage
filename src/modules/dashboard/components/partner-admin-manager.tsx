"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { memberRoleLabel, memberRoles, type MemberRole } from "@/modules/members/roles";
import { workspaceApi } from "../workspace-api";
import styles from "../styles/dashboard.module.css";

type Invitation = { _id: string; invitedEmail: string; role: MemberRole; status: "PENDING" | "ACCEPTED" | "DECLINED" | "REVOKED" | "EXPIRED"; expiresAt: string };
type Member = { id: string; name: string; email: string | null; role: MemberRole; isCurrentUser: boolean };
type CreatedInvitation = { invitationId: string; invitationUrl: string; emailSent: boolean; emailFailed: boolean };
const dateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" });
const statusLabels = { PENDING: "Pending", ACCEPTED: "Accepted", DECLINED: "Declined", REVOKED: "Revoked", EXPIRED: "Expired" };

export function PartnerAdminManager({ weddingId }: { weddingId: string }) {
  const base = "/api/v1/weddings/" + weddingId;
  const [members, setMembers] = useState<Member[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [link, setLink] = useState<CreatedInvitation | null>(null);
  const [busy, setBusy] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const adminCount = members.filter((member) => member.role === "ADMIN").length;

  const load = useCallback(async () => {
    setBusy(true);
    setLoadError("");
    try {
      const [people, invites] = await Promise.all([
        workspaceApi<{ members: Member[] }>(base + "/members"),
        workspaceApi<{ invitations: Invitation[] }>(base + "/admin-invitations"),
      ]);
      setMembers(people.members);
      setInvitations(invites.invitations);
    } catch (cause) { setLoadError(cause instanceof Error ? cause.message : "Could not load members."); }
    finally { setBusy(false); }
  }, [base]);
  useEffect(() => { void load(); }, [load]);

  async function copyLink(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Invitation link copied.");
    } catch {
      setMessage("Select the secure link and copy it manually.");
    }
  }

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    setMessage("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const delivery = submitter instanceof HTMLButtonElement && submitter.value === "LINK" ? "LINK" : "EMAIL";
    try {
      const result = await workspaceApi<CreatedInvitation>(base + "/admin-invitations", {
        method: "POST", body: JSON.stringify({ email: form.get("email"), role: form.get("role"), delivery }),
      });
      setLink(result);
      formElement.reset();
      if (delivery === "LINK") await copyLink(result.invitationUrl);
      else setMessage(result.emailSent ? "Invitation accepted for email delivery." : result.emailFailed
        ? "Email delivery could not be confirmed. You can copy the secure link."
        : "Email delivery is unavailable. You can copy the secure link.");
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not create invitation."); }
    finally { setSaving(false); }
  }

  async function manage(target: Invitation | Member) {
    if (saving) return;
    const isInvitation = "_id" in target;
    const description = isInvitation ? "Revoke this invitation?" : "Remove access for " + target.name + "?";
    if (!window.confirm(description)) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      if (isInvitation) {
        await workspaceApi(base + "/admin-invitations/" + target._id + "/revoke", { method: "POST" });
        setLink((current) => current?.invitationId === target._id ? null : current);
        setMessage("Invitation revoked.");
      } else {
        const result = await workspaceApi<{ removedCurrentUser: boolean }>(base + "/members/" + target.id, { method: "DELETE" });
        if (result.removedCurrentUser) {
          window.location.assign("/dashboard");
          return;
        }
        setMessage("Member access removed.");
      }
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update access."); }
    finally { setSaving(false); }
  }

  return <>
    <section className={styles.panel} aria-labelledby="invite-member-title">
      <h2 id="invite-member-title">Invite Member</h2>
      <p>Invite someone using their sign-in email. Invitations expire after seven days.</p>
      <form className={styles.editorForm} onSubmit={(event) => void invite(event)}>
        <div className={styles.grid}>
          <label>Email address<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
          <label>Role<select name="role" defaultValue="MANAGER">
            {memberRoles.map((role) => <option key={role} value={role}>{memberRoleLabel[role]}</option>)}
          </select></label>
        </div>
        <div className={styles.actions}>
          <button className={styles.primary} value="EMAIL" disabled={saving} type="submit">Send invitation</button>
          <button className={styles.secondary} value="LINK" disabled={saving} type="submit">Create and copy link</button>
        </div>
      </form>
      {link && <div className={styles.memberLink}>
        <label>Secure invitation link<input readOnly value={link.invitationUrl} onFocus={(event) => event.currentTarget.select()} /></label>
        <button className={styles.secondary} type="button" onClick={() => void copyLink(link.invitationUrl)}>Copy link</button>
      </div>}
      {error && <p className={styles.error} role="alert">{error}</p>}
      {message && <p className={styles.success} role="status">{message}</p>}
    </section>
    <section className={styles.panel} aria-labelledby="manage-members-title">
      <h2 id="manage-members-title">Manage Members</h2>
      {busy ? <p role="status">Loading members...</p> : loadError
        ? <div role="alert"><p>{loadError}</p><button className={styles.secondary} type="button" onClick={() => void load()}>Retry</button></div>
        : <>
          <h3>Active members</h3>
          <ul className={styles.memberList}>{members.map((member) => <li key={member.id}>
            <div><strong>{member.name}{member.isCurrentUser && " (you)"}</strong>{member.email && <small>{member.email}</small>}</div>
            <span className={styles.memberBadge}>{memberRoleLabel[member.role]}</span>
            {member.role === "ADMIN" && adminCount === 1 ? <small>Last Admin</small> : <button className={styles.danger} disabled={saving} type="button" onClick={() => void manage(member)} aria-label={"Remove " + member.name}>Remove</button>}
          </li>)}</ul>
          <h3>Invitations</h3>
          {invitations.length ? <ul className={styles.memberList}>{invitations.map((invitation) => <li key={invitation._id}>
            <div><strong>{invitation.invitedEmail}</strong><small>{memberRoleLabel[invitation.role]}{invitation.status === "PENDING" && " | Expires " + dateFormat.format(new Date(invitation.expiresAt))}</small></div>
            <span className={styles.memberBadge}>{statusLabels[invitation.status]}</span>
            {invitation.status === "PENDING" && <button className={styles.danger} disabled={saving} type="button" onClick={() => void manage(invitation)} aria-label={"Revoke invitation for " + invitation.invitedEmail}>Revoke</button>}
          </li>)}</ul> : <p>No invitations yet.</p>}
        </>}
    </section>
  </>;
}
