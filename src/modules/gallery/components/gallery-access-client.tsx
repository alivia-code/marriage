"use client";

import { useEffect, useState, type FormEvent } from "react";
import styles from "@/modules/dashboard/styles/dashboard.module.css";

type Photo = { id: string; title: string; alt: string; caption: string; createdAt: string };

export function GalleryAccessClient({ token, title, eventId, canUpload, canViewApproved }: { token: string; title: string; eventId?: string; canUpload: boolean; canViewApproved: boolean }) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [loading, setLoading] = useState(canViewApproved);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (!canViewApproved) return;
    let active = true;
    void fetch(`/api/v1/gallery/access/${token}/photos`).then(async (response) => {
      const result = await response.json() as { success: boolean; message?: string; data?: { photos: Photo[] } };
      if (!response.ok || !result.success || !result.data) throw new Error(result.message ?? "Gallery could not be loaded.");
      if (active) setPhotos(result.data.photos);
    }).catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Gallery could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [canViewApproved, refresh, token]);

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setMessage("");
    const form = event.currentTarget;
    try {
      const response = await fetch(`/api/v1/gallery/access/${token}/uploads`, { method: "POST", body: new FormData(form) });
      const result = await response.json() as { success: boolean; message?: string };
      if (!response.ok || !result.success) throw new Error(result.message ?? "Photo upload failed.");
      form.reset(); setMessage("Photo uploaded. It will appear after the couple approves it."); setRefresh((value) => value + 1);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Photo upload failed."); }
    finally { setSaving(false); }
  }

  return <main className={styles.dashboardPage}>
    <section className={styles.panel}>
      <p className={styles.kicker}>Private wedding gallery</p>
      <h1>{title}</h1>
      {eventId && <p>Event album</p>}
      {error && <p className={styles.error} role="alert">{error}</p>}{message && <p className={styles.success} role="status">{message}</p>}
      {canUpload && <form className={styles.editorForm} onSubmit={upload}>
        <h2>Share a photo</h2>
        <label>Photo<input name="file" type="file" accept="image/jpeg,image/png,image/webp" required /></label>
        <label>Photo title<input name="title" maxLength={160} /></label>
        <label>Alternative text<input name="alt" maxLength={300} /></label>
        <label>Caption<textarea name="caption" maxLength={500} /></label>
        {eventId && <input type="hidden" name="eventId" value={eventId} />}
        <p>JPEG, PNG or WebP · maximum 10 MB · photos remain private until approved.</p>
        <button className={styles.primary} disabled={saving} type="submit">{saving ? "Uploading…" : "Upload photo"}</button>
      </form>}
      {canViewApproved && <section aria-labelledby="approved-photos-title">
        <h2 id="approved-photos-title">Approved photos</h2>
        {loading ? <p role="status">Loading approved photos…</p> : photos.length ? <div className={styles.grid}>{photos.map((photo) => <figure key={photo.id}>
          {/* Private media is authorized by the expiring gallery token in this URL. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/v1/gallery/access/${token}/photos/${photo.id}`} alt={photo.alt || photo.title || "Approved wedding photo"} loading="lazy" />
          {photo.title && <figcaption><strong>{photo.title}</strong>{photo.caption && <p>{photo.caption}</p>}</figcaption>}
        </figure>)}</div> : <p>No approved photos have been shared yet.</p>}
      </section>}
    </section>
  </main>;
}
