"use client";

import { useEffect, useState } from "react";
import styles from "../styles/dashboard.module.css";

type Entity = { _id: string; fullName?: string; familyName?: string };
type EventOption = { id: string; title: string };
type Api<T> = { success: boolean; message?: string; data?: T };

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, headers: { ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers } });
  const result = await response.json() as Api<T>;
  if (!response.ok || !result.success || !result.data) throw new Error(result.message ?? "Event assignments could not be loaded.");
  return result.data;
}

export function GuestEventAssignments({ weddingId, guests, families, events }: { weddingId: string; guests: Entity[]; families: Entity[]; events: EventOption[] }) {
  const [subjectType, setSubjectType] = useState<"GUEST" | "FAMILY">("GUEST");
  const [subjectId, setSubjectId] = useState("");
  const [selectedEventIds, setSelectedEventIds] = useState<string[]>([]);
  const [inheritsFamily, setInheritsFamily] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const subjects = subjectType === "GUEST" ? guests.map((item) => ({ id: item._id, label: item.fullName ?? "Guest" })) : families.map((item) => ({ id: item._id, label: item.familyName ?? "Family" }));
  const url = "/api/v1/weddings/" + weddingId + "/guest-event-assignments";

  useEffect(() => { setSubjectId(""); setSelectedEventIds([]); setInheritsFamily(false); setError(""); setMessage(""); }, [subjectType]);
  useEffect(() => {
    if (!subjectId) return;
    let active = true;
    setLoading(true); setError(""); setMessage("");
    void request<{ assignedEventIds: string[]; inheritsFamily: boolean }>(url + "?subjectType=" + subjectType + "&subjectId=" + subjectId)
      .then((result) => { if (active) { setSelectedEventIds(result.assignedEventIds); setInheritsFamily(result.inheritsFamily); } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Assignments could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [subjectId, subjectType, url]);

  async function save(inherit = false) {
    if (!subjectId) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const result = await request<{ assignedEventIds: string[]; inheritsFamily: boolean }>(url, { method: "PUT", body: JSON.stringify({ subjectType, subjectId, eventIds: inherit ? [] : selectedEventIds, inheritFamily: inherit }) });
      setSelectedEventIds(result.assignedEventIds); setInheritsFamily(result.inheritsFamily); setMessage(inherit ? "Guest now inherits the family event defaults." : "Event eligibility saved.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Assignments could not be saved."); }
    finally { setSaving(false); }
  }

  return <fieldset className={styles.sectionEditor}><legend>Guest event eligibility</legend>
    <p>Choose the events each family or guest can be invited to. Individual selections override family defaults. Guests without assignments are not eligible for an event.</p>
    <div className={styles.grid}>
      <label>Assign by<select value={subjectType} onChange={(event) => setSubjectType(event.target.value as "GUEST" | "FAMILY")}><option value="GUEST">Individual guest</option><option value="FAMILY">Family default</option></select></label>
      <label>{subjectType === "GUEST" ? "Guest" : "Family group"}<select value={subjectId} onChange={(event) => setSubjectId(event.target.value)}><option value="">Choose {subjectType === "GUEST" ? "guest" : "family"}</option>{subjects.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
    </div>
    {error && <p className={styles.error} role="alert">{error}</p>}{message && <p className={styles.success} role="status">{message}</p>}
    {subjectId && (loading ? <p role="status">Loading event eligibility…</p> : events.length ? <>
      {subjectType === "GUEST" && inheritsFamily && <p className={styles.notice}>This guest inherits the family default. Saving a change creates an individual override.</p>}
      <div className={styles.editorForm}>{events.map((event) => <label key={event.id}><span><input type="checkbox" checked={selectedEventIds.includes(event.id)} disabled={saving} onChange={(change) => setSelectedEventIds((current) => change.target.checked ? [...current, event.id] : current.filter((id) => id !== event.id))} /> {event.title}</span></label>)}</div>
      <div className={styles.actions}><button className={styles.secondary} type="button" disabled={saving} onClick={() => void save()}>Save event assignments</button>{subjectType === "GUEST" && !inheritsFamily && <button className={styles.secondary} type="button" disabled={saving} onClick={() => void save(true)}>Use family defaults</button>}</div>
    </> : <p className={styles.notice}>Publish at least one event before assigning guest eligibility.</p>)}
  </fieldset>;
}
