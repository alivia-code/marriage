"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import styles from "../styles/dashboard.module.css";
import { GuestEventAssignments } from "./guest-event-assignments";
import { WeddingSideField } from "./wedding-side-field";
import type { WeddingSide } from "@/modules/guests/domain/wedding-side";

type Guest = { _id: string; fullName: string; phoneNumber?: string; email?: string; familyGroupId?: string; notes?: string; side?: WeddingSide | null };
type Family = { _id: string; familyName: string; side?: WeddingSide | null };
const sideLabel = (side?: WeddingSide | null) => side === "BRIDE" ? "Bride’s side" : side === "GROOM" ? "Groom’s side" : "Side not specified";
type EventItem = { id: string; title: string; dateLabel: string; venue: string };
type Invitation = { _id: string; recipientType: string; status: string; expiresAt?: string; createdAt: string };
type Data<T> = { success: boolean; message?: string; data?: T };

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, headers: { ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers } });
  const result = await response.json() as Data<T>;
  if (!response.ok || !result.success || !result.data) throw new Error(result.message ?? "Request failed.");
  return result.data;
}

export function GuestManager({ weddingId, publicationRevision }: { weddingId: string; publicationRevision: number }) {
  const [guests, setGuests] = useState<Guest[]>([]);
  const [families, setFamilies] = useState<Family[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [recipientType, setRecipientType] = useState<"GUEST" | "FAMILY">("GUEST");
  const [recipientId, setRecipientId] = useState("");
  const [eventIds, setEventIds] = useState<string[]>([]);
  const [shareUrl, setShareUrl] = useState("");
  const [approvedInvitationId, setApprovedInvitationId] = useState("");
  const [editingGuest, setEditingGuest] = useState<Guest | null>(null);
  const [busy, setBusy] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setBusy(true); setError("");
    try {
      const [guestData, familyData, eventData, inviteData] = await Promise.all([
        request<{ guests: Guest[] }>(`/api/v1/weddings/${weddingId}/guests`),
        request<{ families: Family[] }>(`/api/v1/weddings/${weddingId}/families`),
        request<{ events: EventItem[] }>(`/api/v1/weddings/${weddingId}/events?status=PUBLISHED`),
        request<{ invitations: Invitation[] }>(`/api/v1/weddings/${weddingId}/invitations`),
      ]);
      setGuests(guestData.guests); setFamilies(familyData.families); setEvents(eventData.events); setInvitations(inviteData.invitations);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load guest records."); }
    finally { setBusy(false); }
  }, [weddingId]);

  useEffect(() => { void load(); }, [load, publicationRevision]);

  async function addGuest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setMessage("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      await request(`/api/v1/weddings/${weddingId}/guests`, { method: "POST", body: JSON.stringify({ side: form.get("side") || null, fullName: String(form.get("fullName")), phoneNumber: String(form.get("phoneNumber") ?? ""), email: String(form.get("email") ?? ""), familyGroupId: String(form.get("familyGroupId") ?? ""), notes: String(form.get("notes") ?? "") }) });
      formElement.reset(); setMessage("Guest added."); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Guest could not be added."); }
    finally { setSaving(false); }
  }

  async function addFamily(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setMessage("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      await request(`/api/v1/weddings/${weddingId}/families`, { method: "POST", body: JSON.stringify({ side: form.get("side") || null, familyName: String(form.get("familyName")), notes: String(form.get("notes") ?? "") }) });
      formElement.reset(); setMessage("Family group created. Add guests to it from the guest form."); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Family group could not be created."); }
    finally { setSaving(false); }
  }

  async function updateGuest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingGuest) return;
    setSaving(true); setError(""); setMessage("");
    const form = new FormData(event.currentTarget);
    try {
      await request("/api/v1/weddings/" + weddingId + "/guests/" + editingGuest._id, { method: "PATCH", body: JSON.stringify({ side: form.get("side") || null, fullName: String(form.get("fullName")), phoneNumber: String(form.get("phoneNumber") ?? ""), email: String(form.get("email") ?? ""), familyGroupId: String(form.get("familyGroupId") ?? ""), notes: String(form.get("notes") ?? "") }) });
      setEditingGuest(null); setMessage("Guest details updated."); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Guest details could not be updated."); }
    finally { setSaving(false); }
  }

  async function archiveGuest(guest: Guest) {
    if (!window.confirm("Archive " + guest.fullName + "? Existing invitation snapshots remain unchanged.")) return;
    setSaving(true); setError(""); setMessage("");
    try {
      await request("/api/v1/weddings/" + weddingId + "/guests/" + guest._id, { method: "DELETE" });
      if (editingGuest?._id === guest._id) setEditingGuest(null);
      setMessage("Guest archived."); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Guest could not be archived."); }
    finally { setSaving(false); }
  }

  async function updateFamilySide(event: FormEvent<HTMLFormElement>, familyId: string) {
    event.preventDefault();
    const side = new FormData(event.currentTarget).get("side") || null;
    setSaving(true); setError(""); setMessage("");
    try {
      await request(`/api/v1/weddings/${weddingId}/families`, { method: "PATCH", body: JSON.stringify({ familyId, side }) });
      setMessage("Family wedding side updated.");
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Family side could not be updated."); }
    finally { setSaving(false); }
  }

  async function prepareInvitation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setMessage(""); setShareUrl("");
    try {
      const result = await request<{ invitationId: string }>(`/api/v1/weddings/${weddingId}/invitations`, { method: "POST", body: JSON.stringify({ recipientType, recipientId, eventIds }) });
      setMessage(`Invitation ${result.invitationId} is waiting for Admin approval.`); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Invitation could not be prepared."); }
    finally { setSaving(false); }
  }

  async function approveInvitation(invitationId: string) {
    setSaving(true); setError(""); setMessage("");
    try {
      const result = await request<{ invitationId: string; shareUrl: string }>(`/api/v1/weddings/${weddingId}/invitations/${invitationId}/approve`, { method: "POST" });
      setShareUrl(result.shareUrl); setApprovedInvitationId(result.invitationId);
      setMessage("Invitation approved. Choose whether to send it by email or share its secure link manually.");
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Invitation could not be approved."); }
    finally { setSaving(false); }
  }

  async function rejectInvitation(invitationId: string) {
    if (!window.confirm("Reject this prepared invitation? It will not be sent to its recipients.")) return;
    setSaving(true); setError(""); setMessage("");
    try {
      await request(`/api/v1/weddings/${weddingId}/invitations/${invitationId}/reject`, { method: "POST" });
      setMessage("Invitation rejected."); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Invitation could not be rejected."); }
    finally { setSaving(false); }
  }

  async function sendInvitationEmail() {
    if (!approvedInvitationId || !shareUrl) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const token = new URL(shareUrl).pathname.split("/").at(-1);
      if (!token) throw new Error("Invitation token is unavailable. Revoke and create a new invitation link.");
      const result = await request<{ sentCount: number; failedCount: number }>(`/api/v1/weddings/${weddingId}/invitations/${approvedInvitationId}/send`, { method: "POST", body: JSON.stringify({ token }) });
      setMessage(`Sent ${result.sentCount} email${result.sentCount === 1 ? "" : "s"}${result.failedCount ? `; ${result.failedCount} failed` : ""}.`); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Invitation email could not be sent."); }
    finally { setSaving(false); }
  }

  async function revokeInvitation(invitationId: string) {
    if (!window.confirm("Revoke this invitation link? The guest will lose access immediately.")) return;
    setSaving(true); setError(""); setMessage("");
    try {
      await request(`/api/v1/weddings/${weddingId}/invitations/${invitationId}/revoke`, { method: "POST" });
      setMessage("Invitation access revoked."); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Invitation could not be revoked."); }
    finally { setSaving(false); }
  }

  async function copyLink() {
    try { await navigator.clipboard.writeText(shareUrl); setMessage("Invitation link copied."); }
    catch { setError("Clipboard access is unavailable. Select and copy the link manually."); }
  }

  return <section className={styles.panel} aria-labelledby="guest-manager-title">
    <h2 id="guest-manager-title">Guests and invitations</h2>
    <p>Invite records are individual even when an invitation is prepared for a family group. RSVP choices are saved per guest and event.</p>
    {error && <p className={styles.error} role="alert">{error}</p>}{message && <p className={styles.success} role="status">{message}</p>}
    {busy ? <p role="status">Loading guest records…</p> : <>
      <div className={styles.grid}>
        <form id="add-guest" className={styles.editorForm} onSubmit={addGuest}>
          <h3>Add an individual guest</h3>
          <WeddingSideField />
          <label>Full name<input name="fullName" required maxLength={120} /></label>
          <label>Mobile number<input name="phoneNumber" type="tel" placeholder="+919876543210" pattern="\+[1-9][0-9]{7,14}" /></label>
          <label>Email<input name="email" type="email" maxLength={254} /></label>
          <label>Family group<select name="familyGroupId" defaultValue=""><option value="">No family group</option>{families.map((family) => <option key={family._id} value={family._id}>{family.familyName}</option>)}</select></label>
          <button className={styles.secondary} disabled={saving} type="submit">Add guest</button>
        </form>
        <form className={styles.editorForm} onSubmit={addFamily}>
          <h3>Create a family group</h3>
          <WeddingSideField />
          <label>Family name<input name="familyName" required maxLength={160} /></label>
          <label>Notes<textarea name="notes" maxLength={1000} /></label>
          <button className={styles.secondary} disabled={saving} type="submit">Create family group</button>
        </form>
      </div>
      <hr className={styles.divider} />
      <h3>Family groups</h3>
      {families.map((family) => <form key={family._id} className={styles.editorForm} onSubmit={(event) => void updateFamilySide(event, family._id)}>
        <strong>{family.familyName}</strong>
        <WeddingSideField value={family.side} />
        <button className={styles.secondary} type="submit" disabled={saving}>Save family side</button>
      </form>)}
      <h3>Guest list ({guests.length})</h3>
      {guests.length ? <ul>{guests.map((guest) => <li key={guest._id}>
        {guest.fullName} · {sideLabel(guest.side)}
        {guest.email ? ` · ${guest.email}` : ""}{guest.phoneNumber ? ` · ${guest.phoneNumber}` : ""}
        <div className={styles.actions}><button className={styles.secondary} type="button" disabled={saving} onClick={() => setEditingGuest(guest)}>Edit</button><button className={styles.danger} type="button" disabled={saving} onClick={() => void archiveGuest(guest)}>Archive</button></div>
      </li>)}</ul> : <p>No guests added yet.</p>}
      {editingGuest && <form className={styles.editorForm} onSubmit={updateGuest}>
        <h3>Edit {editingGuest.fullName}</h3>
        <WeddingSideField key={editingGuest._id} value={editingGuest.side} />
        <label>Full name<input name="fullName" defaultValue={editingGuest.fullName} required maxLength={120} /></label>
        <label>Mobile number<input name="phoneNumber" type="tel" defaultValue={editingGuest.phoneNumber ?? ""} pattern="\+[1-9][0-9]{7,14}" /></label>
        <label>Email<input name="email" type="email" defaultValue={editingGuest.email ?? ""} maxLength={254} /></label>
        <label>Family group<select name="familyGroupId" defaultValue={editingGuest.familyGroupId ?? ""}><option value="">No family group</option>{families.map((family) => <option key={family._id} value={family._id}>{family.familyName}</option>)}</select></label>
        <label>Notes<textarea name="notes" defaultValue={editingGuest.notes ?? ""} maxLength={1000} /></label>
        <div className={styles.actions}><button className={styles.primary} disabled={saving} type="submit">Save guest</button><button className={styles.secondary} disabled={saving} type="button" onClick={() => setEditingGuest(null)}>Cancel</button></div>
      </form>}
      <GuestEventAssignments weddingId={weddingId} guests={guests} families={families} events={events.map(({ id, title }) => ({ id, title }))} />
      <hr className={styles.divider} />
      <h3 id="invitations">Create a guest invitation</h3>
      <p>Choose who to invite and which events they can respond to. An Admin must approve the invitation before a share link is created.</p>
      {!events.length && <p className={styles.notice}>Publish the wedding website and at least one wedding event before preparing invitations.</p>}
      <form className={styles.editorForm} onSubmit={prepareInvitation}>
        <label>Who is this invitation for?<select value={recipientType} onChange={(e) => { setRecipientType(e.target.value as "GUEST" | "FAMILY"); setRecipientId(""); }}><option value="GUEST">Individual guest</option><option value="FAMILY">Family group</option></select></label>
        <label>{recipientType === "GUEST" ? "Guest" : "Family group"}<select value={recipientId} onChange={(e) => setRecipientId(e.target.value)} required><option value="">{recipientType === "GUEST" ? "Choose a guest" : "Choose a family"}</option>{(recipientType === "GUEST" ? guests : families).map((recipient) => <option key={recipient._id} value={recipient._id}>{"fullName" in recipient ? recipient.fullName : recipient.familyName}</option>)}</select></label>
        <fieldset className={styles.sectionEditor}><legend>Invited events</legend>
          {events.map((event) => <label key={event.id}><input type="checkbox" checked={eventIds.includes(event.id)} onChange={(e) => setEventIds((current) => e.target.checked ? [...current, event.id] : current.filter((id) => id !== event.id))} /> {event.title} · {event.dateLabel}</label>)}
        </fieldset>
        <button className={styles.primary} disabled={saving || !events.length || !recipientId || !eventIds.length} type="submit">Create for Admin approval</button>
      </form>
      <hr className={styles.divider} />
      <h3>Invitation approvals</h3>
      {invitations.length ? <ul>{invitations.map((invitation) => <li key={invitation._id}>
        {invitation.recipientType} · {invitation.status}
        {invitation.status === "PENDING_APPROVAL" && <div className={styles.actions}><button className={styles.secondary} disabled={saving} onClick={() => void approveInvitation(invitation._id)} type="button">Approve &amp; create link</button><button className={styles.danger} disabled={saving} onClick={() => void rejectInvitation(invitation._id)} type="button">Reject</button></div>}
        {(invitation.status === "APPROVED" || invitation.status === "SENT") && <button className={styles.danger} disabled={saving} onClick={() => void revokeInvitation(invitation._id)} type="button">Revoke</button>}
      </li>)}</ul> : <p>No invitations yet.</p>}
      {shareUrl && <div className={styles.notice}><label>Secure invitation link<input readOnly value={shareUrl} /></label><div className={styles.actions}><button className={styles.secondary} type="button" onClick={() => void copyLink()}>Copy link</button><button className={styles.secondary} disabled={saving} type="button" onClick={() => void sendInvitationEmail()}>Send by email</button></div><small>Link shown once after approval. Email delivery uses Resend when configured; you can also share the link manually.</small></div>}
    </>}
  </section>;
}
