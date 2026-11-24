"use client";

import { useEffect, useState } from "react";
import { GuestEventChoices, GuestRecipientPicker, type Family, type Guest, type GuestEventOption, type RecipientSelection } from "./guest-recipient";
import { workspaceApi } from "../workspace-api";
import styles from "../styles/dashboard.module.css";

type SavedAssignment = { assignedEventIds: string[]; inheritsFamily: boolean };
type Assignment = SavedAssignment & { familyEventIds: string[] };

export function GuestEventAssignments({ weddingId, guests, families, events, publicationRevision, onSaved, onPrepareInvitation }: {
  weddingId: string; guests: Guest[]; families: Family[]; events: GuestEventOption[]; publicationRevision: number;
  onSaved: () => void; onPrepareInvitation: (recipient: RecipientSelection) => void;
}) {
  const [selection, setSelection] = useState<RecipientSelection>({ type: "GUEST", id: "" });
  const [assignment, setAssignment] = useState<Assignment | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [inherit, setInherit] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [retry, setRetry] = useState(0);
  const url = "/api/v1/weddings/" + weddingId + "/guest-event-assignments";
  const { type, id } = selection;
  const guest = type === "GUEST" ? guests.find((item) => item._id === id) : undefined;
  const familyId = guest?.familyGroupId;
  const family = families.find((item) => item._id === familyId);
  const currentRecipient = Boolean(guest || (type === "FAMILY" && families.some((item) => item._id === id)));
  const checked = inherit ? assignment?.familyEventIds ?? [] : selected;
  const dirty = assignment && (inherit !== assignment.inheritsFamily || checked.length !== assignment.assignedEventIds.length || checked.some((eventId) => !assignment.assignedEventIds.includes(eventId)));

  useEffect(() => {
    if (!id || !currentRecipient || !events.length) return;
    const controller = new AbortController();
    setAssignment(null);
    setError("");
    setMessage("");
    const query = new URLSearchParams({ subjectType: type, subjectId: id });
    void workspaceApi<Assignment>(url + "?" + query, { signal: controller.signal, cache: "no-store" })
      .then((saved) => {
        if (controller.signal.aborted) return;
        setAssignment(saved);
        setSelected(saved.assignedEventIds);
        setInherit(saved.inheritsFamily);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Could not load event assignments.");
      });
    return () => controller.abort();
  }, [id, type, familyId, currentRecipient, events.length, publicationRevision, retry, url]);

  async function save() {
    if (!assignment || saving) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const saved = await workspaceApi<SavedAssignment>(url, { method: "PUT", body: JSON.stringify({
        subjectType: type, subjectId: id, eventIds: inherit ? [] : selected, inheritFamily: inherit,
      }) });
      setAssignment({ ...saved, familyEventIds: saved.inheritsFamily ? saved.assignedEventIds : assignment.familyEventIds });
      setSelected(saved.assignedEventIds);
      setInherit(saved.inheritsFamily);
      setMessage(saved.inheritsFamily ? "Saved. This guest now uses the family events." : type === "FAMILY" ? "Family events saved." : "Guest events saved.");
      onSaved();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save event assignments."); }
    finally { setSaving(false); }
  }

  return <section id="guest-event-assignments" className={`${styles.panel} ${styles.guestFlow}`} aria-labelledby="guest-event-assignment-title">
    <h2 id="guest-event-assignment-title">Choose Events for Guests</h2>
    <p>Family events apply by default. Set different events for an individual guest when needed.</p>
    <div className={styles.editorForm}>
      <GuestRecipientPicker selection={selection} guests={guests} families={families} disabled={saving} onChange={(recipient) => {
        setSelection(recipient);
        setAssignment(null);
        setError("");
        setMessage("");
      }} />
      {error && <p className={styles.error} role="alert">{error}</p>}
      {message && <p className={styles.success} role="status">{message}</p>}
      {!events.length ? <p className={styles.notice}>Publish wedding events before assigning them.</p>
        : currentRecipient && (!assignment ? error
          ? <button className={styles.secondary} type="button" onClick={() => setRetry((current) => current + 1)}>Retry loading events</button>
          : <p role="status">Loading saved events...</p>
          : <>
            {family && <label className={styles.inheritChoice}>
              <span><input type="checkbox" checked={inherit} disabled={saving} onChange={(event) => { setInherit(event.target.checked); setMessage(""); }} /> Use {family.familyName} events</span>
            </label>}
            <GuestEventChoices events={events} selected={checked} disabled={saving || inherit} label={inherit ? "Family events" : "Available events"} onChange={(eventId, isChecked) => {
              setSelected((current) => isChecked ? [...current, eventId] : current.filter((entry) => entry !== eventId));
              setMessage("");
            }} />
            <div className={styles.actions}>
              <button className={styles.primary} type="button" disabled={saving || !dirty} onClick={() => void save()}>{saving ? "Saving..." : "Save event selections"}</button>
              <button className={styles.secondary} type="button" disabled={saving || Boolean(dirty)} onClick={() => onPrepareInvitation(selection)}>Prepare an invitation</button>
            </div>
          </>)}
    </div>
  </section>;
}
