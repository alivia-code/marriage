"use client";

import { useEffect, useState, type FormEvent } from "react";
import styles from "@/modules/website/styles/public-wedding-homepage.module.css";
import type { WeddingEvent } from "@/modules/website/website-content";

type Guest = { id: string; fullName: string };
type EventOption = Pick<WeddingEvent, "id" | "title" | "date" | "dateLabel" | "startTime" | "venue">;
type Rsvp = { guestId: string; eventId: string; response: "ACCEPTED" | "DECLINED" };
const eventDateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeZone: "UTC" });

export function GuestRsvpForm({ token, guests, events }: { token: string; guests: Guest[]; events: EventOption[] }) {
  const [responses, setResponses] = useState<Record<string, Rsvp["response"]>>({});
  const [busy, setBusy] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const keyFor = (guestId: string, eventId: string) => `${guestId}:${eventId}`;

  useEffect(() => {
    let active = true;
    void fetch(`/api/v1/guest/invitation/${token}/rsvp`).then(async (response) => {
      const result = await response.json() as { success: boolean; message?: string; data?: { responses: Rsvp[]; locked: boolean } };
      if (!response.ok || !result.success || !result.data) throw new Error(result.message ?? "Could not load RSVP choices.");
      if (active) {
        setResponses(Object.fromEntries(result.data.responses.map((item) => [keyFor(item.guestId, item.eventId), item.response])));
      }
    }).catch((cause: unknown) => {
      if (active) setLoadError(cause instanceof Error && !(cause instanceof SyntaxError) ? cause.message : "Could not load RSVP choices.");
    })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [token, loadAttempt]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || loadError || saving) return;
    const submitted = Object.entries(responses).map(([key, response]) => {
      const separator = key.indexOf(":");
      return { guestId: key.slice(0, separator), eventId: key.slice(separator + 1), response };
    });
    if (!submitted.length) { setError("Choose Accept or Decline for at least one event."); return; }
    setSaving(true); setError(""); setMessage("");
    try {
      const result = await fetch(`/api/v1/guest/invitation/${token}/rsvp`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ responses: submitted }),
      });
      const payload = await result.json() as { success: boolean; message?: string; data?: { locked: boolean } };
      if (!result.ok || !payload.success) throw new Error(payload.message ?? "Your RSVP could not be saved.");
      setMessage("Your RSVP was saved. You can return to this invitation to update your choices.");
    } catch (cause) { setError(cause instanceof Error && !(cause instanceof SyntaxError) ? cause.message : "Your RSVP could not be saved."); }
    finally { setSaving(false); }
  }

  if (busy) return <p className={styles.rsvpStatus} role="status">Loading your invitation…</p>;
  if (loadError) return <div className={styles.rsvpForm}>
    <p className={styles.rsvpFeedback} role="alert">{loadError}</p>
    <button className={styles.secondaryButton} type="button" onClick={() => {
      setBusy(true);
      setLoadError("");
      setLoadAttempt((current) => current + 1);
    }}>Try again</button>
  </div>;
  if (!guests.length || !events.length) return <p className={styles.rsvpIntro}>There are no guests or events available for an RSVP on this invitation. Please contact the hosts if you think this is an error.</p>;
  return <form className={styles.rsvpForm} onSubmit={submit}>
    {guests.map((guest) => <fieldset className={styles.rsvpEvents} key={guest.id} disabled={saving}>
      <legend>{guest.fullName}</legend>
      {events.map((event) => {
        const choice = keyFor(guest.id, event.id);
        const dateLabel = event.dateLabel || eventDateFormat.format(new Date(`${event.date}T00:00:00Z`));
        return <div className={styles.rsvpEvent} key={event.id}>
          <div className={styles.rsvpEventDetails}>
            <strong>{event.title}</strong>
            <time dateTime={`${event.date}T${event.startTime}+05:30`}>{dateLabel} · {event.startTime} IST</time>
            {event.venue && <span>{event.venue}</span>}
          </div>
          <div className={styles.rsvpChoices} role="radiogroup" aria-label={`${guest.fullName}: ${event.title}`}>
            {(["ACCEPTED", "DECLINED"] as const).map((response) => (
              <label key={response}>
                <input type="radio" name={choice} checked={responses[choice] === response} onChange={() => {
                  setResponses((current) => ({ ...current, [choice]: response }));
                  setMessage("");
                  setError("");
                }} />
                {response === "ACCEPTED" ? "Accept" : "Decline"}
              </label>
            ))}
          </div>
        </div>;
      })}
    </fieldset>)}
    {error && <p className={styles.rsvpFeedback} role="alert">{error}</p>}
    {message && <p className={styles.rsvpFeedback} role="status">{message}</p>}
    <button className={styles.primaryButton} disabled={saving || !Object.keys(responses).length} type="submit">{saving ? "Saving…" : "Save RSVP"}</button>
  </form>;
}
