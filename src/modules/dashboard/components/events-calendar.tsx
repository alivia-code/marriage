"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { createEventSchema, eventTimeOrderMessage, MAX_WEBSITE_EVENTS, websiteEventSchema, type WeddingEvent } from "@/modules/website/website-content";
import { EventDetails, formatEventTimes } from "@/modules/website/components/event-details";
import { workspaceApi } from "../workspace-api";
import { WorkspaceIcon } from "./dashboard-shell";
import styles from "../styles/events-calendar.module.css";

const monthFormat = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const dateFormat = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const todayInIndia = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" });
const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const asDate = (date: string) => new Date(`${date}T00:00:00Z`);
const sortEvents = (events: WeddingEvent[]) => [...events].sort((a, b) =>
  a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime) || a.title.localeCompare(b.title));
const newEvent = (date: string, venue: string): WeddingEvent => ({
  id: "", title: "", date, dateLabel: "", startTime: "12:00", endTime: "", venue,
  ceremony: "", address: "", description: "", attire: "", note: "", visibility: "PUBLIC",
});
const eventInputSchema = websiteEventSchema.omit({ id: true });

function EventEditor({ initial, onClose, onSave }: {
  initial: WeddingEvent; onClose: () => void; onSave: (event: WeddingEvent, initial: WeddingEvent) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [values, setValues] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const changing = Boolean(initial.id);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  const change = <K extends keyof WeddingEvent>(key: K, value: WeddingEvent[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    setError("");
  };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const timesChanged = values.startTime !== initial.startTime || values.endTime !== initial.endTime;
    if (changing && timesChanged && values.endTime && values.endTime <= values.startTime) {
      setError(eventTimeOrderMessage);
      return;
    }
    const date = asDate(values.date);
    const parsed = (changing ? eventInputSchema : createEventSchema).safeParse({
      ...values,
      dateLabel: values.date === initial.date && initial.dateLabel ? initial.dateLabel :
        Number.isFinite(date.getTime()) ? dateFormat.format(date) : "",
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setError(issue.path[0] === "title" ? "Enter an event name." : issue.message);
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSave({ ...parsed.data, id: initial.id }, initial);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The event could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  return <dialog ref={dialog} className={styles.dialog} aria-labelledby="event-editor-title" onCancel={(event) => {
    event.preventDefault();
    if (!saving) onClose();
  }} onClick={(event) => {
    if (!saving && event.target === event.currentTarget) {
      const bounds = event.currentTarget.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onClose();
    }
  }}>
    <div className={styles.dialogHeader}>
      <h2 id="event-editor-title">{changing ? "Edit Event" : "Add Event"}</h2>
      <button type="button" className={styles.monthButton} aria-label="Close event editor" disabled={saving} onClick={onClose}><WorkspaceIcon name="close" /></button>
    </div>
    <form className={styles.form} onSubmit={(event) => void submit(event)}>
      {!changing && <p className={styles.requiredNote}>All fields are required unless marked optional.</p>}
      <label>Event Name<input autoFocus required maxLength={120} placeholder="e.g., Mehendi Afternoon" value={values.title} onChange={(event) => change("title", event.target.value)} /></label>
      <label>Event Date<input required type="date" min="0001-01-01" max="9999-12-31" value={values.date} onChange={(event) => change("date", event.target.value)} /></label>
      <div className={styles.formPair}>
        <label>Start Time<input required type="time" value={values.startTime} onChange={(event) => change("startTime", event.target.value)} /></label>
        <label>End Time<input required={!changing || Boolean(initial.endTime)} type="time" value={values.endTime ?? ""} onChange={(event) => change("endTime", event.target.value)} /></label>
      </div>
      <label>Venue Name<input required={!changing || Boolean(initial.venue)} maxLength={200} value={values.venue} onChange={(event) => change("venue", event.target.value)} /></label>
      <label>Venue Address<input required={!changing || Boolean(initial.address)} maxLength={300} value={values.address} onChange={(event) => change("address", event.target.value)} /></label>
      <label>Dress Code (optional)<input maxLength={200} value={values.attire} onChange={(event) => change("attire", event.target.value)} /></label>
      <label>Additional Instructions (optional)<textarea rows={2} maxLength={300} value={values.note} onChange={(event) => change("note", event.target.value)} /></label>
      <label>Google Maps Link (optional)<input type="url" maxLength={2048} value={values.mapsUrl ?? ""} onChange={(event) => change("mapsUrl", event.target.value)} /></label>
      <label>YouTube livestream link (optional)
        <input type="url" inputMode="url" maxLength={2048} placeholder="https://www.youtube.com/live/…" value={values.youtubeLivestreamUrl ?? ""} onChange={(event) => change("youtubeLivestreamUrl", event.target.value)} />
      </label>
      <details className={styles.details}>
        <summary>Additional event details</summary>
        <div className={styles.formPair}>
          <label>Ceremony label<input maxLength={80} value={values.ceremony} onChange={(event) => change("ceremony", event.target.value)} /></label>
        </div>
        <label>Description (optional)<textarea rows={3} maxLength={1500} value={values.description} onChange={(event) => change("description", event.target.value)} /></label>
        <div className={styles.formPair}>
          <label>Website visibility<select value={values.visibility} onChange={(event) => change("visibility", event.target.value as WeddingEvent["visibility"])}>
            <option value="PUBLIC">Show on public website</option><option value="PRIVATE">Invitation only</option>
          </select></label>
        </div>
      </details>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <div className={styles.dialogActions}>
        <button type="button" className={styles.secondary} disabled={saving} onClick={onClose}>Cancel</button>
        <button type="submit" className={styles.primary} disabled={saving}>{saving ? "Saving…" : "Save Event"}</button>
      </div>
    </form>
  </dialog>;
}

export function EventsCalendar({ weddingId, weddingDate, defaultVenue, openAdd, onAddOpened, onEventsChange }: {
  weddingId: string; weddingDate: string | null; defaultVenue: string; openAdd: boolean;
  onAddOpened: () => void; onEventsChange: (events: WeddingEvent[]) => void;
}) {
  const today = todayInIndia.format(new Date());
  const endpoint = `/api/v1/weddings/${weddingId}/events`;
  const [events, setEvents] = useState<WeddingEvent[] | null>(null);
  const [month, setMonth] = useState((weddingDate ?? today).slice(0, 7));
  const [selectedDate, setSelectedDate] = useState("");
  const [editing, setEditing] = useState<WeddingEvent | null>(null);
  const [deletingId, setDeletingId] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    void workspaceApi<{ events: WeddingEvent[] }>(endpoint, { signal: controller.signal, cache: "no-store" }).then((result) => {
      if (controller.signal.aborted) return;
      const ordered = sortEvents(result.events);
      const reference = ordered.find((event) => event.date >= today)?.date ?? ordered.at(-1)?.date ?? weddingDate ?? today;
      setEvents(ordered);
      setMonth(reference.slice(0, 7));
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Events could not be loaded.");
    });
    return () => controller.abort();
  }, [attempt, endpoint, today, weddingDate]);

  useEffect(() => {
    if (!openAdd || events === null) return;
    if (events.length < MAX_WEBSITE_EVENTS) {
      setEditing(newEvent(weddingDate && weddingDate >= today ? weddingDate : today, defaultVenue));
    }
    onAddOpened();
  }, [defaultVenue, events, onAddOpened, openAdd, today, weddingDate]);

  const firstDay = asDate(`${month}-01`);
  const nextMonth = new Date(firstDay);
  nextMonth.setUTCMonth(firstDay.getUTCMonth() + 1, 0);
  const days = nextMonth.getUTCDate();
  const eventCounts = new Map<string, number>();
  for (const event of events ?? []) eventCounts.set(event.date, (eventCounts.get(event.date) ?? 0) + 1);
  const visibleEvents = (events ?? []).filter((event) => !selectedDate || event.date === selectedDate);
  const atEventLimit = (events?.length ?? 0) >= MAX_WEBSITE_EVENTS;
  const canAdd = events !== null && !deletingId && !atEventLimit;

  function changeMonth(offset: number) {
    const next = new Date(firstDay);
    next.setUTCMonth(firstDay.getUTCMonth() + offset);
    setMonth(next.toISOString().slice(0, 7));
    setSelectedDate("");
  }

  function storeEvents(next: WeddingEvent[]) {
    const ordered = sortEvents(next);
    setEvents(ordered);
    onEventsChange(ordered);
  }

  async function saveEvent(input: WeddingEvent, initial: WeddingEvent) {
    if (!events) return;
    const { id, startTime, endTime, youtubeLivestreamUrl, ...details } = input;
    const body = {
      ...details,
      ...(!id || startTime !== initial.startTime ? { startTime } : {}),
      ...(!id || endTime !== initial.endTime ? { endTime } : {}),
      ...(!id || (youtubeLivestreamUrl ?? "") !== (initial.youtubeLivestreamUrl ?? "") ? { youtubeLivestreamUrl } : {}),
    };
    const { event } = await workspaceApi<{ event: WeddingEvent }>(id ? `${endpoint}/${encodeURIComponent(id)}` : endpoint, {
      method: id ? "PATCH" : "POST", body: JSON.stringify(body),
    });
    storeEvents([...events.filter((entry) => entry.id !== event.id), event]);
    setMonth(event.date.slice(0, 7));
    if (selectedDate) setSelectedDate(event.date);
    setError("");
    setMessage(id ? "Event updated." : "Event added.");
  }

  async function removeEvent(event: WeddingEvent) {
    if (!events || !window.confirm(`Delete “${event.title}” from the schedule? Any published copy stays visible until you publish again.`)) return;
    setDeletingId(event.id);
    setError("");
    setMessage("");
    try {
      await workspaceApi(`${endpoint}/${encodeURIComponent(event.id)}`, { method: "DELETE" });
      storeEvents(events.filter((entry) => entry.id !== event.id));
      setMessage("Event deleted.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The event could not be deleted.");
    } finally {
      setDeletingId("");
    }
  }

  const add = () => {
    if (canAdd) setEditing(newEvent(selectedDate || (weddingDate && weddingDate >= today ? weddingDate : today), defaultVenue));
  };

  return <section id="events" className={styles.page} aria-labelledby="events-title">
    <div className={styles.heading}>
      <div>
        <p className={styles.eyebrow}>Celebration Schedule</p>
        <h1 id="events-title">Events &amp; Calendar</h1>
        <p>Plan and organize your wedding celebrations in one place.</p>
      </div>
      <button type="button" className={styles.primary} disabled={!canAdd} onClick={add}><WorkspaceIcon name="add" /> Add Event</button>
    </div>
    {error && <p className={styles.error} role="alert">{error} {events === null && <button type="button" className={styles.secondary} onClick={() => setAttempt((value) => value + 1)}>Retry</button>}</p>}
    {message && <p className={styles.notice} role="status">{message}</p>}
    {atEventLimit && <p className={styles.notice}>The celebration schedule can hold up to {MAX_WEBSITE_EVENTS} events. Delete an event to add another.</p>}
    {events === null && !error && <p role="status">Loading celebrations…</p>}
    {events !== null && <div className={styles.layout}>
      <section className={styles.celebrations} aria-labelledby="celebrations-title">
        <div className={styles.listHeading}>
          <h2 id="celebrations-title">{selectedDate ? dateFormat.format(asDate(selectedDate)) : "Upcoming Celebrations"}</h2>
          <span className={styles.count} aria-label={`${visibleEvents.length} celebrations`}>{visibleEvents.length}</span>
          {selectedDate && <button type="button" className={styles.clear} onClick={() => setSelectedDate("")}>Clear date filter <WorkspaceIcon name="close" /></button>}
        </div>
        {visibleEvents.length > 0 ? <div className={styles.eventList}>
          {visibleEvents.map((event) => <article key={event.id} className={styles.event}>
            <div className={styles.eventMeta}>
              <time dateTime={event.date} className={styles.dateBadge}>{dateFormat.format(asDate(event.date))}</time>
              <time dateTime={event.startTime}><WorkspaceIcon name="schedule" />{formatEventTimes(event)}</time>
            </div>
            <div className={styles.eventActions}>
              <button type="button" className={styles.secondary} aria-label={`Edit ${event.title}`} disabled={Boolean(deletingId)} onClick={() => setEditing(event)}><WorkspaceIcon name="edit" /> Edit</button>
              <button type="button" className={styles.secondary} aria-label={`Delete ${event.title}`} disabled={Boolean(deletingId)} onClick={() => void removeEvent(event)}><WorkspaceIcon name="delete" /> Delete</button>
            </div>
            <div className={styles.eventContent}>
              <h3>{event.title}</h3>
              <EventDetails event={event} />
              {event.description && <p className={styles.description}>{event.description}</p>}
            </div>
          </article>)}
        </div> : <div className={styles.empty}>
          <WorkspaceIcon name="event_available" />
          <h3>{selectedDate ? "No celebrations on this date" : "No celebrations planned yet"}</h3>
          <p>Add an event to start building your celebration schedule.</p>
          <button type="button" className={styles.primary} disabled={!canAdd} onClick={add}><WorkspaceIcon name="add" /> Add Event</button>
        </div>}
      </section>
      <section className={styles.calendar} aria-labelledby="calendar-month-label">
        <div className={styles.calendarHeading}>
          <h2 id="calendar-month-label" aria-live="polite">{monthFormat.format(firstDay)}</h2>
          <div>
            <button type="button" className={styles.monthButton} aria-label="Previous month" disabled={month === "0001-01"} onClick={() => changeMonth(-1)}><WorkspaceIcon name="chevron_left" /></button>
            <button type="button" className={styles.monthButton} aria-label="Next month" disabled={month === "9999-12"} onClick={() => changeMonth(1)}><WorkspaceIcon name="chevron_right" /></button>
          </div>
        </div>
        <div className={styles.calendarGrid}>
          {weekdays.map((day) => <span key={day} className={styles.weekday}>{day}</span>)}
          {Array.from({ length: firstDay.getUTCDay() }, (_, index) => <span key={`leading-${index}`} aria-hidden="true" />)}
          {Array.from({ length: days }, (_, index) => {
            const day = index + 1;
            const date = `${month}-${String(day).padStart(2, "0")}`;
            const count = eventCounts.get(date) ?? 0;
            return <button type="button" key={date} className={styles.day} data-date={date} data-scheduled={count > 0}
              aria-label={`${dateFormat.format(asDate(date))}${count ? `, ${count} scheduled` : ""}`}
              aria-current={date === today ? "date" : undefined} aria-pressed={selectedDate === date}
              onClick={() => setSelectedDate((current) => current === date ? "" : date)}>
              <span>{day}</span>{count > 0 && <span className={styles.dot} aria-hidden="true" />}
            </button>;
          })}
        </div>
        <div className={styles.legend}><span><span className={styles.dot} aria-hidden="true" /> Celebration scheduled</span><span>Select a date to filter</span></div>
      </section>
    </div>}
    {editing && <EventEditor initial={editing} onClose={() => setEditing(null)} onSave={saveEvent} />}
  </section>;
}
