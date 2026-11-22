"use client";

import { useEffect, useState, type FormEvent } from "react";
import styles from "../styles/dashboard.module.css";

type Profile = { weddingTitle: string; weddingDate: string | null; location: { venue?: string; city?: string; state?: string; country?: string } };
type Api<T> = { success: boolean; message?: string; data?: T };

async function request<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const result = await response.json() as Api<T>;
  if (!response.ok || !result.success || !result.data) throw new Error(result.message ?? "Wedding details could not be saved.");
  return result.data;
}

export function WeddingProfileManager({ weddingId, profile, onUpdated }: { weddingId: string; profile: Profile; onUpdated: (profile: Profile) => void }) {
  const [title, setTitle] = useState(profile.weddingTitle);
  const [date, setDate] = useState(profile.weddingDate ?? "");
  const [location, setLocation] = useState({ venue: profile.location.venue ?? "", city: profile.location.city ?? "", state: profile.location.state ?? "", country: profile.location.country ?? "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  useEffect(() => {
    setTitle(profile.weddingTitle); setDate(profile.weddingDate ?? "");
    setLocation({ venue: profile.location.venue ?? "", city: profile.location.city ?? "", state: profile.location.state ?? "", country: profile.location.country ?? "" });
  }, [profile]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setMessage("");
    try {
      const result = await request<{ wedding: Profile }>("/api/v1/weddings/" + weddingId, { weddingTitle: title, weddingDate: date || null });
      onUpdated(result.wedding); setMessage("Wedding title and date saved.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Wedding details could not be saved."); }
    finally { setSaving(false); }
  }

  async function saveLocation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setMessage("");
    try {
      const result = await request<{ location: Profile["location"] }>("/api/v1/weddings/" + weddingId + "/location", location);
      onUpdated({ ...profile, location: result.location }); setMessage("Wedding location saved.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Wedding location could not be saved."); }
    finally { setSaving(false); }
  }

  return <section className={styles.panel} aria-labelledby="wedding-profile-title">
    <h2 id="wedding-profile-title">Wedding details</h2>
    <p>These workspace details are separate from the public website draft. Update the website draft separately, then publish it to change what guests see.</p>
    {error && <p className={styles.error} role="alert">{error}</p>}{message && <p className={styles.success} role="status">{message}</p>}
    <form className={styles.editorForm} onSubmit={saveProfile}>
      <label>Wedding title<input value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={160} /></label>
      <label>Wedding date<input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
      <button className={styles.secondary} disabled={saving} type="submit">Save title and date</button>
    </form>
    <form id="venue" className={styles.editorForm} onSubmit={saveLocation}>
      <h3>Location</h3>
      <div className={styles.grid}>
        <label>Venue<input value={location.venue} maxLength={200} onChange={(event) => setLocation({ ...location, venue: event.target.value })} /></label>
        <label>City<input value={location.city} maxLength={100} onChange={(event) => setLocation({ ...location, city: event.target.value })} /></label>
        <label>State<input value={location.state} maxLength={100} onChange={(event) => setLocation({ ...location, state: event.target.value })} /></label>
        <label>Country<input value={location.country} maxLength={100} onChange={(event) => setLocation({ ...location, country: event.target.value })} /></label>
      </div>
      <button className={styles.secondary} disabled={saving} type="submit">Save location</button>
    </form>
  </section>;
}
