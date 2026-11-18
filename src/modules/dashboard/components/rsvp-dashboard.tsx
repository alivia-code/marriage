"use client";

import { useCallback, useEffect, useState } from "react";
import styles from "../styles/dashboard.module.css";

type Summary = {
  invitedGuests: number;
  accepted: number;
  declined: number;
  pending: number;
  events: Array<{ eventId: string; title: string; date: string; invited: number; accepted: number; declined: number; pending: number }>;
  guestResponses: Array<{ guestId: string; guestName: string; eventId: string; eventTitle: string; response: "ACCEPTED" | "DECLINED" | "PENDING"; respondedAt: string | null }>;
};
type Api<T> = { success: boolean; message?: string; data?: T };

export function RsvpDashboard({ weddingId }: { weddingId: string }) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/v1/weddings/${weddingId}/rsvp/summary`, { cache: "no-store" });
      const result = await response.json() as Api<Summary>;
      if (!response.ok || !result.success || !result.data) throw new Error(result.message ?? "RSVP summary could not be loaded.");
      setSummary(result.data);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "RSVP summary could not be loaded."); }
    finally { setBusy(false); }
  }, [weddingId]);
  useEffect(() => { void load(); }, [load]);

  return <section className={styles.panel} aria-labelledby="rsvp-dashboard-title">
    <h2 id="rsvp-dashboard-title">Guest RSVP summary</h2>
    <p>Counts cover current, approved invitations and individual guest responses for each invited event.</p>
    {error && <p className={styles.error} role="alert">{error}<button className={styles.secondary} type="button" onClick={() => void load()}>Retry</button></p>}
    {busy ? <p role="status">Loading RSVP responses…</p> : summary && <>
      <div className={styles.grid} aria-live="polite">
        <p className={styles.notice}>Invited guests<strong>{summary.invitedGuests}</strong></p>
        <p className={styles.success}>Accepted responses<strong>{summary.accepted}</strong></p>
        <p className={styles.notice}>Declined responses<strong>{summary.declined}</strong></p>
        <p className={styles.notice}>Pending responses<strong>{summary.pending}</strong></p>
      </div>
      <h3>By event</h3>
      {summary.events.length ? <div className={styles.tableWrap}><table><thead><tr><th scope="col">Event</th><th scope="col">Invited</th><th scope="col">Accepted</th><th scope="col">Declined</th><th scope="col">Pending</th></tr></thead><tbody>{summary.events.map((event) => <tr key={event.eventId}><th scope="row">{event.title}</th><td>{event.invited}</td><td>{event.accepted}</td><td>{event.declined}</td><td>{event.pending}</td></tr>)}</tbody></table></div> : <p>Publish wedding events and approve invitations to see RSVP totals.</p>}
      <h3>Individual responses</h3>
      {summary.guestResponses.length ? <div className={styles.tableWrap}><table><thead><tr><th scope="col">Guest</th><th scope="col">Event</th><th scope="col">Response</th><th scope="col">Received</th></tr></thead><tbody>{summary.guestResponses.map((item) => <tr key={`${item.guestId}:${item.eventId}`}><th scope="row">{item.guestName}</th><td>{item.eventTitle}</td><td>{item.response}</td><td>{item.respondedAt ? new Date(item.respondedAt).toLocaleString() : "—"}</td></tr>)}</tbody></table></div> : <p>No guest responses have been submitted yet.</p>}
    </>}
  </section>;
}
