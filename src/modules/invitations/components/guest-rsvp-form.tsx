"use client";

import { useEffect, useState, type FormEvent } from "react";
import styles from "@/modules/website/styles/public-wedding-homepage.module.css";

type Guest = { id: string; fullName: string };
type EventOption = { id: string; title: string; dateLabel: string; venue: string };
type Rsvp = { guestId: string; eventId: string; response: "ACCEPTED" | "DECLINED" };

export function GuestRsvpForm({ token, guests, events }: { token: string; guests: Guest[]; events: EventOption[] }) {
  const [responses, setResponses] = useState<Record<string, Rsvp["response"]>>({});
  const [busy, setBusy] = useState(true);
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
    }).catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Could not load RSVP choices."); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [token]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const submitted = Object.entries(responses).map(([key, response]) => {
      const [guestId, eventId] = key.split(":");
      return { guestId, eventId, response };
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
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Your RSVP could not be saved."); }
    finally { setSaving(false); }
  }

  if (busy) return <p className={styles.rsvpStatus} role="status">Loading your invitation…</p>;
  if (!guests.length || !events.length) return <p className={styles.rsvpIntro}>There are no guests or events available for an RSVP on this invitation. Please contact the hosts if you think this is an error.</p>;
  return <form className={styles.rsvpForm} onSubmit={submit}>
    {guests.map((guest) => <fieldset className={styles.rsvpEvents} key={guest.id}>
      <legend>{guest.fullName}</legend>
      {events.map((event) => {
        const choice = keyFor(guest.id, event.id);
        return <div className={styles.rsvpEvent} key={event.id}>
          <span><strong>{event.title}</strong><small>{event.dateLabel} · {event.venue}</small></span>
          <div role="group" aria-label={`${guest.fullName}: ${event.title}`}>
            <label><input type="radio" name={choice} checked={responses[choice] === "ACCEPTED"} onChange={() => setResponses((current) => ({ ...current, [choice]: "ACCEPTED" }))} /> Accept</label>
            <label><input type="radio" name={choice} checked={responses[choice] === "DECLINED"} onChange={() => setResponses((current) => ({ ...current, [choice]: "DECLINED" }))} /> Decline</label>
          </div>
        </div>;
      })}
    </fieldset>)}
    {error && <p className={styles.unavailableNote} role="alert">{error}</p>}
    {message && <p className={styles.unavailableNote} role="status">{message}</p>}
    <button className={styles.primaryButton} disabled={saving || !Object.keys(responses).length} type="submit">{saving ? "Saving…" : "Save RSVP"}</button>
  </form>;
}
