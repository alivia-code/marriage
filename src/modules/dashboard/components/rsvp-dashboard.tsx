"use client";

import { useCallback, useEffect, useState } from "react";
import styles from "../styles/dashboard.module.css";

type Summary = {
  invitedGuests: number;
  accepted: number;
  declined: number;
  pending: number;
  events: Array<{ eventId: string; title: string; date: string; invitedHeadcount: string; attendingHeadcount: string; accepted: number; declined: number; pending: number }>;
  guestResponses: Array<{ guestId: string; guestName: string; eventId: string; eventTitle: string; response: "ACCEPTED" | "DECLINED" | "PENDING"; headcount: number; respondedAt: string | null }>;
};
type Api<T> = { success: boolean; message?: string; data?: T };
const responseLabels = { ACCEPTED: "Accepted", DECLINED: "Declined", PENDING: "Awaiting reply" };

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
    <p>See who has replied and how many people are coming to each event.</p>
    {error && <p className={styles.error} role="alert">{error}<button className={styles.secondary} type="button" onClick={() => void load()}>Retry</button></p>}
    {busy ? <p role="status">Loading RSVP responses…</p> : summary && <>
      <dl className={styles.rsvpTotals} aria-live="polite">
        <div><dt>Guest names invited</dt><dd>{summary.invitedGuests}</dd></div>
        <div><dt>Accepted replies</dt><dd>{summary.accepted}</dd></div>
        <div><dt>Declined replies</dt><dd>{summary.declined}</dd></div>
        <div><dt>Awaiting reply</dt><dd>{summary.pending}</dd></div>
      </dl>
      <p>Response totals count each guest’s choice for each event.</p>
      <h3>By event</h3>
      {summary.events.length ? <ul className={styles.guestInvitationList}>{summary.events.map((event) => <li key={event.eventId}>
        <strong>{event.title}</strong>
        <dl className={styles.rsvpTotals}>
          <div><dt>People invited</dt><dd>{BigInt(event.invitedHeadcount).toLocaleString("en-IN")}</dd></div>
          <div><dt>People attending</dt><dd>{BigInt(event.attendingHeadcount).toLocaleString("en-IN")}</dd></div>
        </dl>
        <p>{event.accepted} accepted · {event.declined} declined · {event.pending} awaiting reply</p>
      </li>)}</ul> : <p>Publish wedding events and approve invitations to see RSVP totals.</p>}
      <h3>Individual responses</h3>
      {summary.guestResponses.length ? <ul className={styles.guestInvitationList}>{summary.guestResponses.map((item) =>
        <li key={`${item.guestId}:${item.eventId}`}>
          <div className={styles.guestInvitationHeading}>
            <div><strong>{item.guestName}</strong><p>{item.eventTitle}</p></div>
            <span className={styles.memberBadge}>{responseLabels[item.response]}{item.response === "ACCEPTED" && ` · ${item.headcount.toLocaleString("en-IN")} attending`}</span>
          </div>
          {item.respondedAt && <small><time dateTime={item.respondedAt}>{new Date(item.respondedAt).toLocaleString("en-IN")}</time></small>}
        </li>)}</ul> : <p>No guest responses have been submitted yet.</p>}
    </>}
  </section>;
}
