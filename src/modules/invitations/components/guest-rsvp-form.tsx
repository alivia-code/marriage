"use client";

import { useEffect, useState, type FormEvent } from "react";
import styles from "@/modules/website/styles/public-wedding-homepage.module.css";
import type { WeddingEvent } from "@/modules/website/website-content";
import { EventDetails, formatEventTimes } from "@/modules/website/components/event-details";
import { resolveRsvpHeadcount } from "@/modules/guests/domain/headcount";

type Guest = { id: string; fullName: string; allowedHeadcount: number };
type Choice = { response: "ACCEPTED" | "DECLINED"; headcount: string };
type Rsvp = { guestId: string; eventId: string; response: Choice["response"] | "PENDING"; headcount: number };
type RsvpPair = Pick<Rsvp, "guestId" | "eventId">;
type RsvpState = { responses: Rsvp[]; protectedPairs: RsvpPair[] };
const eventDateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeZone: "UTC" });
const keyFor = (guestId: string, eventId: string) => `${guestId}:${eventId}`;

function toChoices(responses: Rsvp[]): Record<string, Choice> {
  return Object.fromEntries(responses.flatMap((item) => item.response === "PENDING" ? [] :
    [[keyFor(item.guestId, item.eventId), { response: item.response, headcount: String(item.headcount) }]]));
}

export function GuestRsvpForm({ token, guests, events }: { token: string; guests: Guest[]; events: WeddingEvent[] }) {
  const [responses, setResponses] = useState<Record<string, Choice>>({});
  const [saved, setSaved] = useState<Record<string, Choice>>({});
  const [protectedKeys, setProtectedKeys] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const changed = Object.entries(responses).filter(([key, choice]) => choice.response !== saved[key]?.response || choice.headcount !== saved[key]?.headcount);

  function remember(state: RsvpState) {
    const choices = toChoices(state.responses);
    setSaved(choices);
    setResponses(choices);
    setProtectedKeys(new Set(state.protectedPairs.map(({ guestId, eventId }) => keyFor(guestId, eventId))));
  }

  function choose(key: string, value: Choice) {
    setResponses((current) => ({ ...current, [key]: value }));
    setMessage("");
    setError("");
  }

  useEffect(() => {
    let active = true;
    void fetch(`/api/v1/guest/invitation/${token}/rsvp`).then(async (response) => {
      const result = await response.json() as { success: boolean; message?: string; data?: RsvpState };
      if (!response.ok || !result.success || !result.data) throw new Error(result.message ?? "Could not load RSVP choices.");
      if (active) {
        remember(result.data);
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
    const submitted = changed.map(([key, choice]) => {
      const separator = key.indexOf(":");
      const guestId = key.slice(0, separator);
      const allowance = guests.find((guest) => guest.id === guestId)?.allowedHeadcount ?? 1;
      return { guestId, eventId: key.slice(separator + 1), response: choice.response,
        headcount: resolveRsvpHeadcount(choice.response, Number(choice.headcount), allowance) };
    });
    if (!submitted.length) { setError("Choose Accept or Decline for at least one event."); return; }
    if (submitted.some((reply) => reply.headcount === null)) {
      setError("Enter a whole number within your allowance for each event you’ll attend.");
      return;
    }
    setSaving(true); setError(""); setMessage("");
    try {
      const result = await fetch(`/api/v1/guest/invitation/${token}/rsvp`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ responses: submitted }),
      });
      const payload = await result.json() as {
        success: boolean; message?: string; code?: string; data?: RsvpState; errors?: { protectedPairs?: RsvpPair[] };
      };
      if (payload.code === "RSVP_PROTECTED_BY_INVITATION" && payload.errors?.protectedPairs) {
        const keys = new Set(payload.errors.protectedPairs.map(({ guestId, eventId }) => keyFor(guestId, eventId)));
        setProtectedKeys((current) => new Set([...current, ...keys]));
        setResponses((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !keys.has(key))));
      }
      if (!result.ok || !payload.success || !payload.data) throw new Error(payload.message ?? "Your RSVP could not be saved.");
      remember(payload.data);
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
      <p className={styles.rsvpAllowance}>Up to {guest.allowedHeadcount.toLocaleString("en-IN")} {guest.allowedHeadcount === 1 ? "person" : "people"} per event, including you.</p>
      {events.map((event) => {
        const choice = keyFor(guest.id, event.id);
        const dateLabel = event.dateLabel || eventDateFormat.format(new Date(`${event.date}T00:00:00Z`));
        return <div className={styles.rsvpEvent} key={event.id}>
          <div className={styles.rsvpEventDetails}>
            <strong>{event.title}</strong>
            <time dateTime={`${event.date}T${event.startTime}+05:30`}>{dateLabel} · {formatEventTimes(event)} IST</time>
            <EventDetails event={event} />
          </div>
          {protectedKeys.has(choice) ? <p className={styles.rsvpControls}>
            A reply was saved for this event. Use the invitation with the larger allowance to change it.
          </p> : <div className={styles.rsvpControls}>
            <div className={styles.rsvpChoices} role="radiogroup" aria-label={`${guest.fullName}: ${event.title}`}>
              {(["ACCEPTED", "DECLINED"] as const).map((response) => (
                <label key={response}>
                  <input type="radio" name={choice} checked={responses[choice]?.response === response} onChange={() =>
                    choose(choice, { response, headcount: response === "ACCEPTED" ? "1" : "0" })} />
                  {response === "ACCEPTED" ? "Accept" : "Decline"}
                </label>
              ))}
            </div>
            {responses[choice]?.response === "ACCEPTED" && guest.allowedHeadcount > 1 && <label className={styles.rsvpHeadcount}>
              People attending
              <input type="number" inputMode="numeric" min={1} max={guest.allowedHeadcount} step={1} required
                aria-label={`People attending ${event.title} for ${guest.fullName}`}
                value={responses[choice].headcount} onChange={(event) =>
                  choose(choice, { response: "ACCEPTED", headcount: event.target.value })} />
              <small>Maximum {guest.allowedHeadcount.toLocaleString("en-IN")}</small>
            </label>}
          </div>}
        </div>;
      })}
    </fieldset>)}
    {error && <p className={styles.rsvpFeedback} role="alert">{error}</p>}
    {message && <p className={styles.rsvpFeedback} role="status">{message}</p>}
    <button className={styles.primaryButton} disabled={saving || !changed.length} type="submit">{saving ? "Saving…" : "Save RSVP"}</button>
  </form>;
}
