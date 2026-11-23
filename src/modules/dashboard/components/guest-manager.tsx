"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import styles from "../styles/dashboard.module.css";
import { GuestEventAssignments } from "./guest-event-assignments";
import { GuestInvitationWorkflow } from "./guest-invitation-workflow";
import { sideLabel, type Guest, type Family, type GuestEventOption, type RecipientSelection } from "./guest-recipient";
import { WeddingSideField } from "./wedding-side-field";
import type { WeddingSide } from "@/modules/guests/domain/wedding-side";

type Data<T> = { success: boolean; message?: string; data?: T };

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, headers: { ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers } });
  const result = await response.json() as Data<T>;
  if (!response.ok || !result.success || !result.data) throw new Error(result.message ?? "Request failed.");
  return result.data;
}

export function GuestManager({ weddingId, publicationRevision, canApproveInvitations, openGuestForm, openInvitations, published }: {
  weddingId: string; publicationRevision: number; canApproveInvitations: boolean; openGuestForm: boolean; openInvitations: boolean; published: boolean;
}) {
  const [guests, setGuests] = useState<Guest[]>([]);
  const [families, setFamilies] = useState<Family[]>([]);
  const [events, setEvents] = useState<GuestEventOption[]>([]);
  const [recipient, setRecipient] = useState<RecipientSelection>({ type: "GUEST", id: "" });
  const [assignmentRevision, setAssignmentRevision] = useState(0);
  const [editingGuest, setEditingGuest] = useState<Guest | null>(null);
  const [formMode, setFormMode] = useState<"guest" | "family">("guest");
  const [guestFamilyId, setGuestFamilyId] = useState("");
  const guestName = useRef<HTMLInputElement>(null);
  const familyName = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setBusy(true); setError("");
    try {
      const [guestData, familyData, eventData] = await Promise.all([
        request<{ guests: Guest[] }>(`/api/v1/weddings/${weddingId}/guests`),
        request<{ families: Family[] }>(`/api/v1/weddings/${weddingId}/families`),
        request<{ events: GuestEventOption[] }>(`/api/v1/weddings/${weddingId}/events?status=PUBLISHED`),
      ]);
      setGuests(guestData.guests); setFamilies(familyData.families); setEvents(eventData.events);
      setLoaded(true);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load guest records."); }
    finally { setBusy(false); }
  }, [weddingId]);

  useEffect(() => { void load(); }, [load, publicationRevision]);
  useEffect(() => {
    if (openGuestForm) setFormMode("guest");
  }, [openGuestForm]);
  useEffect(() => {
    if (openInvitations && loaded) document.getElementById("invitations")?.scrollIntoView({ block: "start" });
  }, [openInvitations, loaded]);

  async function addGuest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setMessage("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      await request(`/api/v1/weddings/${weddingId}/guests`, { method: "POST", body: JSON.stringify({ side: form.get("side") || null, fullName: String(form.get("fullName")), phoneNumber: String(form.get("phoneNumber") ?? ""), email: String(form.get("email") ?? ""), familyGroupId: String(form.get("familyGroupId") ?? ""), notes: String(form.get("notes") ?? "") }) });
      formElement.reset(); setGuestFamilyId(""); setMessage("Guest added."); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Guest could not be added."); }
    finally { setSaving(false); }
  }

  async function addFamily(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setMessage("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const side = (form.get("side") || null) as WeddingSide | null;
    try {
      const { family } = await request<{ family: { id: string; familyName: string } }>(`/api/v1/weddings/${weddingId}/families`, {
        method: "POST", body: JSON.stringify({ side, familyName: String(form.get("familyName")), notes: String(form.get("notes") ?? "") }),
      });
      setFamilies((current) => [...current.filter((item) => item._id !== family.id), { _id: family.id, familyName: family.familyName, side }]
        .sort((a, b) => a.familyName.localeCompare(b.familyName)));
      formElement.reset();
      setGuestFamilyId(family.id);
      setFormMode("guest");
      setMessage("Family created and selected. Add a guest to place them in this group.");
      requestAnimationFrame(() => guestName.current?.focus());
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

  const familyOptions = families.map((family) => <option key={family._id} value={family._id}>{family.familyName}</option>);
  const familyNames = new Map(families.map((family) => [family._id, family.familyName]));

  return <>
  <section id="add-guest" className={styles.panel} aria-labelledby="guest-manager-title">
    <h2 id="guest-manager-title">Guests &amp; Families</h2>
    {error && <p className={styles.error} role="alert">{error}</p>}{message && <p className={styles.success} role="status">{message}</p>}
    {!loaded ? (busy ? <p role="status">Loading guest records…</p> : <button className={styles.secondary} type="button" onClick={() => void load()}>Retry loading guests</button>) : <>
      <div className={styles.guestComposer}>
        <div className={styles.guestMode} role="group" aria-label="Choose what to add">
          <button type="button" aria-pressed={formMode === "guest"} aria-controls="individual-guest-form" disabled={saving} onClick={() => setFormMode("guest")}>Individual Guest</button>
          <button type="button" aria-pressed={formMode === "family"} aria-controls="family-group-form" disabled={saving} onClick={() => setFormMode("family")}>Family Group</button>
        </div>
        <div hidden={formMode !== "guest"}>
          <form id="individual-guest-form" className={`${styles.editorForm} ${styles.guestEditor}`} onSubmit={addGuest}>
            <div className={styles.grid}>
              <label>Full name<input ref={guestName} name="fullName" required maxLength={120} /></label>
              <WeddingSideField />
            </div>
            <div>
              <label>Family group (optional)<select name="familyGroupId" value={guestFamilyId} onChange={(event) => setGuestFamilyId(event.target.value)} disabled={!families.length} aria-describedby={!families.length ? "empty-family-help" : undefined}>
                <option value="">{families.length ? "No family group" : "No family groups yet"}</option>
                {familyOptions}
              </select></label>
              {!families.length && <p id="empty-family-help" className={styles.guestFieldHelp}>You can add this guest individually or <button type="button" disabled={saving} onClick={() => {
                setFormMode("family");
                requestAnimationFrame(() => familyName.current?.focus());
              }}>create a family group</button> first.</p>}
            </div>
            <fieldset className={styles.guestContact}>
              <legend>Contact details</legend>
              <div className={styles.grid}>
                <label>Mobile number (optional)<input name="phoneNumber" type="tel" placeholder="+919876543210" pattern="\+[1-9][0-9]{7,14}" /></label>
                <label>Email<input name="email" type="email" maxLength={254} /></label>
              </div>
              <p className={styles.guestFieldHelp}>Add an email to send invitations. Guests without email can use a shared link.</p>
            </fieldset>
            <button className={styles.primary} disabled={saving || busy} type="submit">Add guest</button>
          </form>
        </div>
        <div hidden={formMode !== "family"}>
          <form id="family-group-form" className={`${styles.editorForm} ${styles.guestEditor}`} onSubmit={addFamily}>
            <div className={styles.grid}>
              <label>Family name<input ref={familyName} name="familyName" required maxLength={160} /></label>
              <WeddingSideField />
            </div>
            <label>Notes (optional)<textarea name="notes" maxLength={1000} /></label>
            <button className={styles.primary} disabled={saving || busy} type="submit">Create family group</button>
          </form>
        </div>
      </div>
      <hr className={styles.divider} />
      <h3>Family groups</h3>
      {!families.length && <p>No family groups yet.</p>}
      {families.map((family) => <form key={family._id} className={styles.editorForm} onSubmit={(event) => void updateFamilySide(event, family._id)}>
        <strong>{family.familyName}</strong>
        <WeddingSideField value={family.side} />
        <div className={styles.actions}>
          <button className={styles.secondary} type="submit" disabled={saving}>Save family side</button>
          <button className={styles.secondary} type="button" disabled={saving} onClick={() => {
            setGuestFamilyId(family._id);
            setFormMode("guest");
            requestAnimationFrame(() => guestName.current?.focus());
          }}>Add member</button>
        </div>
      </form>)}
      <h3>Guest list ({guests.length})</h3>
      {guests.length ? <ul>{guests.map((guest) => <li key={guest._id}>
        {guest.fullName} · {sideLabel(guest.side)}
        {guest.familyGroupId && familyNames.has(guest.familyGroupId) && ` · ${familyNames.get(guest.familyGroupId)}`}
        {guest.email ? ` · ${guest.email}` : ""}{guest.phoneNumber ? ` · ${guest.phoneNumber}` : ""}
        <div className={styles.actions}><button className={styles.secondary} type="button" disabled={saving} onClick={() => setEditingGuest(guest)}>Edit</button><button className={styles.danger} type="button" disabled={saving} onClick={() => void archiveGuest(guest)}>Archive</button></div>
      </li>)}</ul> : <p>No guests added yet.</p>}
      {editingGuest && <form key={editingGuest._id} className={styles.editorForm} onSubmit={updateGuest}>
        <h3>Edit {editingGuest.fullName}</h3>
        <WeddingSideField value={editingGuest.side} />
        <label>Full name<input name="fullName" defaultValue={editingGuest.fullName} required maxLength={120} /></label>
        <label>Mobile number<input name="phoneNumber" type="tel" defaultValue={editingGuest.phoneNumber ?? ""} pattern="\+[1-9][0-9]{7,14}" /></label>
        <label>Email<input name="email" type="email" defaultValue={editingGuest.email ?? ""} maxLength={254} /></label>
        <label>Family group (optional)<select name="familyGroupId" defaultValue={editingGuest.familyGroupId ?? ""}><option value="">No family group</option>{familyOptions}</select></label>
        <label>Notes<textarea name="notes" defaultValue={editingGuest.notes ?? ""} maxLength={1000} /></label>
        <div className={styles.actions}><button className={styles.primary} disabled={saving} type="submit">Save guest</button><button className={styles.secondary} disabled={saving} type="button" onClick={() => setEditingGuest(null)}>Cancel</button></div>
      </form>}
    </>}
  </section>
  {loaded && <>
    <GuestEventAssignments weddingId={weddingId} guests={guests} families={families} events={events} publicationRevision={publicationRevision}
      onSaved={() => setAssignmentRevision((current) => current + 1)}
      onPrepareInvitation={(selection) => {
        setRecipient(selection);
        if (window.location.hash === "#invitations") document.getElementById("invitations")?.scrollIntoView();
        else window.location.hash = "invitations";
      }} />
    <GuestInvitationWorkflow weddingId={weddingId} guests={guests} families={families} events={events}
      selection={recipient} onSelectionChange={setRecipient} assignmentRevision={assignmentRevision}
      canApprove={canApproveInvitations} published={published} />
  </>}
  </>;
}
