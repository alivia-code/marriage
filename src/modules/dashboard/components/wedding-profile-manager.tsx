"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { photoUrl } from "@/modules/website/personalization";
import { readCouplePhoto, saveWeddingPhoto } from "../workspace-api";
import { PhotoPicker } from "./wedding-personalization";
import styles from "../styles/dashboard.module.css";
import setupStyles from "../styles/wedding-setup.module.css";

type Profile = { weddingTitle: string; weddingDate: string | null; location: { venue?: string; city?: string; state?: string; country?: string } };
type Api<T> = { success: boolean; message?: string; data?: T };

async function request<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const result = await response.json() as Api<T>;
  if (!response.ok || !result.success || !result.data) throw new Error(result.message ?? "Wedding details could not be saved.");
  return result.data;
}

function WeddingProfilePhoto({ weddingId }: { weddingId: string }) {
  const [photo, setPhoto] = useState<string | null>();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const inFlight = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    readCouplePhoto(weddingId, controller.signal).then(
      ({ photo }) => { if (!controller.signal.aborted) setPhoto(photo); },
      () => { if (!controller.signal.aborted) setError("The couple photo could not be loaded."); },
    );
    return () => controller.abort();
  }, [weddingId, attempt]);

  async function changePhoto(file: File | null) {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true); setError(""); setMessage("");
    try {
      const result = await saveWeddingPhoto(weddingId, "couple", file);
      setPhoto(result.photo);
      setMessage(file ? "Couple photo saved." : "Couple photo removed.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The photo could not be saved. Please try again.");
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return <fieldset className={setupStyles.couplePhotoField}>
    <legend>Couple photo <span>(optional)</span></legend>
    <p>Used in Wedding Overview and your website draft. Publish your website to share the change with guests.</p>
    {photo && <div className={setupStyles.profilePhoto}>
      <Image src={photoUrl(photo)} alt="Saved couple photo" fill unoptimized />
    </div>}
    {photo === undefined ? error
      ? <button className={styles.secondary} type="button" onClick={() => { setError(""); setAttempt((current) => current + 1); }}>Retry loading photo</button>
      : <p role="status">Loading your couple photo…</p>
      : <>
        <small>JPEG, PNG or WebP, up to 3 MB.</small>
        <div className={setupStyles.couplePhotoActions}>
          <PhotoPicker slot="couple" photo={photo ?? undefined} disabled={saving} busy={saving} onChange={(_, file) => void changePhoto(file)} />
        </div>
      </>}
    {error && <p className={styles.error} role="alert">{error}</p>}
    {message && <p className={styles.success} role="status">{message}</p>}
  </fieldset>;
}

export function WeddingProfileManager({ weddingId, setupPending, profile, onUpdated }: { weddingId: string; setupPending?: boolean; profile: Profile; onUpdated: (profile: Profile) => void }) {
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
      const result = await request<{ wedding: Profile }>("/api/v1/weddings/" + weddingId, { weddingTitle: title, weddingDate: date });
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
    {(!profile.weddingDate || !profile.location.venue?.trim() || !profile.location.city?.trim()) && <p className={styles.notice}>Complete the wedding date, city and main venue below. Set individual ceremony times in <a href="#events">Events &amp; Calendar</a>.</p>}
    <p>These workspace details are separate from the public website draft. Update the website draft separately, then publish it to change what guests see.</p>
    <a className={styles.secondary} href={`/dashboard/personalize/${weddingId}${setupPending ? "" : "?edit=1"}`}>{setupPending ? "Continue Wedding Setup" : "Edit Website Personalization"}</a>
    {error && <p className={styles.error} role="alert">{error}</p>}{message && <p className={styles.success} role="status">{message}</p>}
    <form className={styles.editorForm} onSubmit={saveProfile}>
      <label>Wedding title<input value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={160} /></label>
      <label>Wedding date<input required type="date" value={date} max="9999-12-31" onChange={(event) => setDate(event.target.value)} /></label>
      <button className={styles.secondary} disabled={saving} type="submit">Save title and date</button>
    </form>
    <form id="venue" className={styles.editorForm} onSubmit={saveLocation}>
      <h3>Location</h3>
      <div className={styles.grid}>
        <label>Venue<input required value={location.venue} maxLength={200} onChange={(event) => setLocation({ ...location, venue: event.target.value })} /></label>
        <label>City<input required value={location.city} maxLength={100} onChange={(event) => setLocation({ ...location, city: event.target.value })} /></label>
        <label>State<input value={location.state} maxLength={100} onChange={(event) => setLocation({ ...location, state: event.target.value })} /></label>
        <label>Country<input value={location.country} maxLength={100} onChange={(event) => setLocation({ ...location, country: event.target.value })} /></label>
      </div>
      <button className={styles.secondary} disabled={saving} type="submit">Save location</button>
    </form>
    <WeddingProfilePhoto key={weddingId} weddingId={weddingId} />
  </section>;
}
