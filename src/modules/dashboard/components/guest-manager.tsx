"use client";

import { guestContactSchema, guestPhonePattern } from "@/modules/guests/domain/guest-contact";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import styles from "../styles/dashboard.module.css";
import { GuestEventAssignments } from "./guest-event-assignments";
import { GuestInvitationWorkflow } from "./guest-invitation-workflow";
import { GuestEventChoices, sideLabel, type Guest, type Family, type GuestEventOption, type RecipientSelection } from "./guest-recipient";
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
  const [editingContacts, setEditingContacts] = useState(false);
  const showContactInputs = editingContacts || guestContactSchema.safeParse(editingGuest).success;
  const [guestFamilyId, setGuestFamilyId] = useState("");
  const [guestEvents, setGuestEvents] = useState<string[]>([]);
  const [quickInvite, setQuickInvite] = useState<{ guestId: string; eventIds: string[] } | null>(null);
  const guestName = useRef<HTMLInputElement>(null);
  const guestDetails = useRef<HTMLDetailsElement>(null);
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
    if (openGuestForm && loaded) guestName.current?.focus({ preventScroll: true });
  }, [loaded, openGuestForm]);
  useEffect(() => {
    if (openInvitations && loaded) document.getElementById("invitations")?.scrollIntoView({ block: "start" });
  }, [openInvitations, loaded]);

  async function addGuest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setMessage("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      const eventIds = guestEvents.filter((id) => events.some((entry) => entry.id === id));
      const { guest } = await request<{ guest: { id: string } }>(`/api/v1/weddings/${weddingId}/guests`, {
        method: "POST", body: JSON.stringify({ side: form.get("side") || null, fullName: String(form.get("fullName")),
          allowedHeadcount: Number(form.get("allowedHeadcount")), eventIds, phoneNumber: String(form.get("phoneNumber") ?? ""),
          email: String(form.get("email") ?? ""), familyGroupId: guestFamilyId }),
      });
      formElement.reset(); setGuestFamilyId(""); setGuestEvents([]);
      setQuickInvite(eventIds.length ? { guestId: guest.id, eventIds } : null);
      setAssignmentRevision((current) => current + 1);
      setMessage("Guest added."); await load();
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
      if (guestDetails.current) guestDetails.current.open = true;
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
      const contact = (["phoneNumber", "email"] as const).flatMap((key) => {
        const value = form.get(key);
        return typeof value === "string" && value !== editingGuest[key] ? [[key, value]] : [];
      });
      await request("/api/v1/weddings/" + weddingId + "/guests/" + editingGuest._id, { method: "PATCH", body: JSON.stringify({
        side: form.get("side") || null, fullName: String(form.get("fullName")), allowedHeadcount: Number(form.get("allowedHeadcount")),
        ...Object.fromEntries(contact), familyGroupId: String(form.get("familyGroupId") ?? ""), notes: String(form.get("notes") ?? ""),
      }) });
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
  {openInvitations && (!loaded || error) && <section id={loaded ? undefined : "invitations"} className={`${styles.panel} ${styles.guestFlow}`}>
    {!loaded && <h2>Send Invitations</h2>}
    {error ? <>
      <p className={styles.error} role="alert">{error}</p>
      <button className={styles.secondary} type="button" onClick={() => void load()}>Retry loading invitations</button>
    </> : <p role="status">Loading invitations…</p>}
  </section>}
  <section id="add-guest" className={`${styles.panel} ${styles.guestFlow}`} aria-labelledby="guest-manager-title" hidden={openInvitations}>
    <h2 id="guest-manager-title">Guest list</h2>
    {error && <p className={styles.error} role="alert">{error}</p>}{message && <p className={styles.success} role="status">{message}</p>}
    {!loaded ? (busy ? <p role="status">Loading guest records…</p> : <button className={styles.secondary} type="button" onClick={() => void load()}>Retry loading guests</button>) : <>
      <div className={styles.guestComposer}>
        <h3>Add a guest</h3>
          <form id="individual-guest-form" className={`${styles.editorForm} ${styles.guestEditor}`} onSubmit={addGuest} onInvalid={(event) => {
            if (guestDetails.current?.contains(event.target as Node)) guestDetails.current.open = true;
          }}>
            <div className={styles.grid}>
              <label>Guest name<input ref={guestName} name="fullName" required maxLength={120} /></label>
              <label>Allowed headcount<input name="allowedHeadcount" type="number" inputMode="numeric" min={1} max={Number.MAX_SAFE_INTEGER} step={1} defaultValue={1} required aria-describedby="guest-headcount-help" /></label>
            </div>
            <p id="guest-headcount-help" className={styles.guestFieldHelp}>Include the named guest in this total.</p>
            {events.length ? <GuestEventChoices events={events} selected={guestEvents} disabled={saving} label="Events to invite them to"
              onChange={(id, checked) => setGuestEvents((current) => checked ? [...current, id] : current.filter((entry) => entry !== id))} />
              : <p className={styles.notice}>You can add the guest now and choose events after publishing your schedule.</p>}
            <details ref={guestDetails} className={styles.guestContact}>
              <summary>Contact and family details <span>· Contact required</span></summary>
              <div className={styles.grid}>
                <label>Mobile number<input name="phoneNumber" type="tel" autoComplete="tel" placeholder="+919876543210" pattern={guestPhonePattern} required /></label>
                <label>Email address<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
                <WeddingSideField />
                {families.length > 0 && <label>Family group (optional)<select name="familyGroupId" value={guestFamilyId} onChange={(event) => setGuestFamilyId(event.target.value)}>
                  <option value="">No family group</option>{familyOptions}
                </select></label>}
              </div>
              <p className={styles.guestFieldHelp}>Enter both a valid email address and a mobile number with its country code.</p>
            </details>
            <button className={styles.primary} disabled={saving || busy} type="submit">Add guest</button>
          </form>
      </div>
      {quickInvite && published && <button className={styles.secondary} type="button" disabled={busy || saving} onClick={() => {
        setRecipient({ type: "GUEST", id: quickInvite.guestId });
        window.location.hash = "invitations";
      }}>Prepare invitation for added guest</button>}
      <details className={styles.guestGroups}>
        <summary>Manage family groups</summary>
          <form id="family-group-form" className={`${styles.editorForm} ${styles.guestEditor}`} onSubmit={addFamily}>
            <div className={styles.grid}>
              <label>Family name<input name="familyName" required maxLength={160} /></label>
              <WeddingSideField />
            </div>
            <label>Notes (optional)<textarea name="notes" maxLength={1000} /></label>
            <button className={styles.primary} disabled={saving || busy} type="submit">Create family group</button>
          </form>
      {!families.length && <p>No family groups yet.</p>}
      {families.map((family) => <form key={family._id} className={styles.editorForm} onSubmit={(event) => void updateFamilySide(event, family._id)}>
        <strong>{family.familyName}</strong>
        <WeddingSideField value={family.side} />
        <div className={styles.actions}>
          <button className={styles.secondary} type="submit" disabled={saving}>Save family side</button>
          <button className={styles.secondary} type="button" disabled={saving} onClick={() => {
            setGuestFamilyId(family._id);
            if (guestDetails.current) guestDetails.current.open = true;
            requestAnimationFrame(() => guestName.current?.focus());
          }}>Add member</button>
        </div>
      </form>)}
      </details>
      <h3>Saved guests ({guests.length})</h3>
      {guests.length ? <ul className={styles.guestInvitationList}>{guests.map((guest) => <li key={guest._id}>
        <strong>{guest.fullName}</strong> · Up to {guest.allowedHeadcount ?? 1} {(guest.allowedHeadcount ?? 1) === 1 ? "person" : "people"} · {sideLabel(guest.side)}
        {guest.familyGroupId && familyNames.has(guest.familyGroupId) && ` · ${familyNames.get(guest.familyGroupId)}`}
        {guest.email ? ` · ${guest.email}` : ""}{guest.phoneNumber ? ` · ${guest.phoneNumber}` : ""}
        <div className={styles.actions}><button className={styles.secondary} type="button" disabled={saving} onClick={() => {
          setEditingContacts(false);
          setEditingGuest(guest);
        }}>Edit</button><button className={styles.danger} type="button" disabled={saving} onClick={() => void archiveGuest(guest)}>Archive</button></div>
      </li>)}</ul> : <p>No guests added yet.</p>}
      {editingGuest && <form key={editingGuest._id} className={styles.editorForm} onSubmit={updateGuest}>
        <h3>Edit {editingGuest.fullName}</h3>
        <WeddingSideField value={editingGuest.side} />
        <label>Full name<input name="fullName" defaultValue={editingGuest.fullName} required maxLength={120} /></label>
        <label>Allowed headcount<input name="allowedHeadcount" type="number" inputMode="numeric" min={1} max={Number.MAX_SAFE_INTEGER} step={1} defaultValue={editingGuest.allowedHeadcount ?? 1} required /></label>
        <p className={styles.guestFieldHelp}>This applies to new invitations. Existing links keep their original allowance.</p>
        {showContactInputs ? <>
          <label>Mobile number<input name="phoneNumber" type="tel" autoComplete="tel" defaultValue={editingGuest.phoneNumber ?? ""} pattern={guestPhonePattern} required /></label>
          <label>Email address<input name="email" type="email" autoComplete="email" defaultValue={editingGuest.email ?? ""} maxLength={254} required /></label>
        </> : <p className={styles.guestFieldHelp}>This guest has incomplete contact details. <button type="button" onClick={() => setEditingContacts(true)}>Add email and mobile number</button></p>}
        <label>Family group (optional)<select name="familyGroupId" defaultValue={editingGuest.familyGroupId ?? ""}><option value="">No family group</option>{familyOptions}</select></label>
        <label>Notes<textarea name="notes" defaultValue={editingGuest.notes ?? ""} maxLength={1000} /></label>
        <div className={styles.actions}><button className={styles.primary} disabled={saving} type="submit">Save guest</button><button className={styles.secondary} disabled={saving} type="button" onClick={() => setEditingGuest(null)}>Cancel</button></div>
      </form>}
    </>}
  </section>
  {loaded && <>
    <div hidden={openInvitations}>
    <GuestEventAssignments weddingId={weddingId} guests={guests} families={families} events={events} publicationRevision={publicationRevision}
      onSaved={() => setAssignmentRevision((current) => current + 1)}
      onPrepareInvitation={(selection) => {
        setRecipient(selection);
        if (window.location.hash === "#invitations") document.getElementById("invitations")?.scrollIntoView();
        else window.location.hash = "invitations";
      }} />
    </div>
    <GuestInvitationWorkflow weddingId={weddingId} guests={guests} families={families} events={events}
      selection={recipient} onSelectionChange={setRecipient} assignmentRevision={assignmentRevision}
      initialEventIds={recipient.type === "GUEST" && recipient.id === quickInvite?.guestId ? quickInvite.eventIds : undefined}
      canApprove={canApproveInvitations} published={published} />
  </>}
  </>;
}
