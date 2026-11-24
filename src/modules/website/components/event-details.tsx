import type { WeddingEvent } from "../website-content";
import styles from "./event-details.module.css";

const timeFormat = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric", minute: "2-digit", hour12: true, timeZone: "UTC",
});

export function formatEventTimes({ startTime, endTime }: Pick<WeddingEvent, "startTime" | "endTime">) {
  const format = (value: string) => timeFormat.format(new Date(`2000-01-01T${value}:00Z`)).toUpperCase();
  return endTime ? `${format(startTime)} – ${format(endTime)}` : format(startTime);
}

export function EventDetails({ event }: { event: Pick<WeddingEvent, "venue" | "address" | "attire" | "note" | "mapsUrl"> }) {
  return <div className={styles.details}>
    {(event.venue || event.address) && <p>
      {event.venue && <strong>{event.venue}</strong>}
      {event.address && <span className={styles.address}>{event.address}</span>}
    </p>}
    {event.attire && <p><strong>Dress code</strong> {event.attire}</p>}
    {event.note && <p><strong>Good to know</strong> {event.note}</p>}
    {event.mapsUrl && <a href={event.mapsUrl} target="_blank" rel="noopener noreferrer">Get Directions</a>}
  </div>;
}
