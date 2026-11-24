"use client";

import { useEffect, useState } from "react";
import type { DashboardOverviewData } from "../services/overview";
import styles from "../styles/workspace.module.css";
import { WorkspaceIcon } from "./dashboard-shell";
import { formatEventTimes } from "@/modules/website/components/event-details";

const dateFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const monthFormat = new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: "UTC" });
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" });
const asDate = (date: string) => new Date(`${date}T00:00:00Z`);

export function DashboardOverview({ weddingId, weddingDate, title, venue, role, onAddEvent }: {
  weddingId: string; weddingDate: string | null; title: string; venue: string; role: string; onAddEvent: () => void;
}) {
  const [data, setData] = useState<DashboardOverviewData | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    setData(null);
    void fetch(`/api/v1/weddings/${weddingId}/overview`, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok || !payload.success || !payload.data) throw new Error(payload.message ?? "Could not load the overview.");
        if (!controller.signal.aborted) setData(payload.data);
      })
      .catch(() => { if (!controller.signal.aborted) setError("The overview could not be loaded. Please retry."); });
    return () => controller.abort();
  }, [attempt, weddingId]);

  const days = weddingDate ? Math.round((asDate(weddingDate).getTime() - asDate(today()).getTime()) / 86_400_000) : null;
  const schedule = data?.events.filter((event) => event.date >= today()) ?? [];
  return <section id="overview" aria-label="Dashboard overview" className={styles.overview}>
    <div className={styles.hero}>
      <div className={styles.heroIdentity}>
        <span className={styles.heroIcon}><WorkspaceIcon name="favorite" /></span>
        <div><span className={styles.eyebrow}>Wedding workspace · {role === "ADMIN" ? "Admin" : "Manager"}</span>
          <h1>{title}</h1>
          <p>{[venue, weddingDate && dateFormat.format(asDate(weddingDate))].filter(Boolean).join(" · ") || "Wedding date and venue can be added in Wedding Details."}</p>
          {days !== null && days >= 0 && <strong className={styles.countdown}>{days === 0 ? "Wedding day" : `${days} ${days === 1 ? "day" : "days"} remaining`}</strong>}
        </div>
      </div>
      <button type="button" className={styles.primary} onClick={onAddEvent}><WorkspaceIcon name="add" /> New ceremony</button>
    </div>
    {error ? <div className={styles.card} role="alert">{error} <button className={styles.secondary} type="button" onClick={() => setAttempt((value) => value + 1)}>Retry overview</button></div>
      : !data ? <p className={styles.card} role="status">Loading your wedding overview…</p>
      : <>
        <div className={styles.metrics}>
          <Metric href="#guests" label="Guest records" icon="groups" count={data.guests} detail={`${data.families} family groups`} />
          <Metric href="#invitations" label="Active invitations" icon="mail" count={data.invitationsActive} detail={`${data.invitationsPending} awaiting approval`} />
          <Metric href="#rsvp" label="Event responses" icon="how_to_reg" count={data.accepted + data.declined} detail={`${data.accepted} accepted · ${data.declined} declined`} />
          {data.photosPending !== null && <Metric href="#gallery" label="Photo stream" icon="photo_camera" count={data.photosPending} detail="Pending approval" />}
        </div>
        <div className={styles.columns}>
          <section className={styles.card} aria-labelledby="timeline-heading">
            <div className={styles.cardHead}>
              <div><span className={styles.eyebrow}>Timeline</span><h2 id="timeline-heading">Upcoming ceremonies</h2></div>
              <a className={styles.textLink} href="#events">Full schedule</a>
            </div>
            {schedule.length ? <ul className={styles.timeline}>{schedule.slice(0, 4).map((event) => <li key={event.id}>
              <span className={styles.datePill}>{monthFormat.format(asDate(event.date))}<strong>{asDate(event.date).getUTCDate()}</strong></span>
              <div><strong>{event.title}</strong><small>{[formatEventTimes(event), event.venue].filter(Boolean).join(" · ")}</small></div>
              <span className={styles.badge}>{event.published ? (event.attire || "Published") : "Draft"}</span>
            </li>)}</ul> : <p className={styles.empty}>No upcoming ceremonies. Add one to start your timeline.</p>}
          </section>
          <section className={styles.card} aria-labelledby="recent-rsvp-heading">
            <div className={styles.cardHead}><div><span className={styles.eyebrow}>Guest activity</span><h2 id="recent-rsvp-heading">Recent RSVPs</h2></div></div>
            {data.recent.length ? <ul className={styles.responses}>{data.recent.map((row) => <li key={row.id}>
              <div><strong>{row.guest}</strong><small>{row.event}</small></div>
              <span className={styles.badge} data-response={row.response}>{row.response === "ACCEPTED" ? `${row.headcount.toLocaleString("en-IN")} attending` : "Declined"}</span>
            </li>)}</ul> : <p className={styles.empty}>Responses appear here after invited guests RSVP.</p>}
            <a className={styles.secondary} href="#rsvp">Manage RSVPs</a>
          </section>
        </div>
      </>}
  </section>;
}

function Metric({ href, label, icon, count, detail }: { href: string; label: string; icon: string; count: number; detail: string }) {
  return <a className={`${styles.card} ${styles.metric}`} href={href}>
    <span className={styles.metricLabel}>{label}<WorkspaceIcon name={icon} /></span>
    <strong className={styles.metricValue}>{count.toLocaleString("en-IN")}</strong>
    <small>{detail}</small>
  </a>;
}
