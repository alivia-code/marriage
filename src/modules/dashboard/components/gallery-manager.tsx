"use client";

import { useCallback, useEffect, useState } from "react";
import styles from "../styles/dashboard.module.css";

type EventOption = { id: string; title: string };
type Settings = { enabled: boolean; uploadsAllowed: boolean; publicWebsiteEnabled: boolean; requireApproval: boolean };
type Upload = { id: string; eventId?: string; title: string; alt: string; caption: string; approvalStatus: "PENDING" | "APPROVED" | "REJECTED"; createdAt: string };
type ShareLink = { _id: string; eventId?: string; canUpload: boolean; canViewApproved: boolean; expiresAt: string; revokedAt?: string | null };
type Api<T> = { success: boolean; message?: string; data?: T };

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, headers: { ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers } });
  const result = await response.json() as Api<T>;
  if (!response.ok || !result.success || !result.data) throw new Error(result.message ?? "Gallery request failed.");
  return result.data;
}

export function GalleryManager({ weddingId, slug, events, websiteGalleryIds, onAddToWebsite, publicationRevision }: { weddingId: string; slug: string; events: EventOption[]; websiteGalleryIds: string[]; onAddToWebsite: (entry: { src: string; alt: string; title: string; caption: string }) => void; publicationRevision: number }) {
  const base = `/api/v1/weddings/${weddingId}/gallery`;
  const [settings, setSettings] = useState<Settings | null>(null);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [links, setLinks] = useState<ShareLink[]>([]);
  const [publishedEvents, setPublishedEvents] = useState<EventOption[]>([]);
  const [busy, setBusy] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [shareUrl, setShareUrl] = useState("");
  const [eventId, setEventId] = useState("");
  const [canUpload, setCanUpload] = useState(false);
  const [canView, setCanView] = useState(false);

  const refresh = useCallback(async () => {
    setBusy(true); setError("");
    try {
      const [settingsResult, uploadResult, linkResult, eventResult] = await Promise.all([
        request<{ settings: Settings }>(`${base}/settings`),
        request<{ uploads: Upload[] }>(`${base}/uploads`),
        request<{ links: ShareLink[] }>(`${base}/links`),
        request<{ events: EventOption[] }>(`/api/v1/weddings/${weddingId}/events?status=PUBLISHED`),
      ]);
      setSettings(settingsResult.settings); setUploads(uploadResult.uploads); setLinks(linkResult.links);
      setPublishedEvents(eventResult.events);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Gallery could not be loaded."); }
    finally { setBusy(false); }
  }, [base, weddingId]);
  useEffect(() => { void refresh(); }, [refresh, publicationRevision]);

  async function saveSettings(next: Settings) {
    setSaving(true); setError(""); setMessage("");
    try { const result = await request<{ settings: Settings }>(`${base}/settings`, { method: "PATCH", body: JSON.stringify(next) }); setSettings(result.settings); setMessage("Gallery settings saved."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Settings could not be saved."); }
    finally { setSaving(false); }
  }

  async function createLink() {
    setSaving(true); setError(""); setMessage(""); setShareUrl("");
    try {
      const result = await request<{ shareUrl: string }>(`${base}/links`, { method: "POST", body: JSON.stringify({ eventId: eventId || undefined, canUpload, canViewApproved: canView, expiresAt: new Date(Date.now() + 30 * 86400000).toISOString() }) });
      setShareUrl(result.shareUrl); setMessage("A private gallery link was created. Copy it now; the token is shown only once."); await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Gallery link could not be created."); }
    finally { setSaving(false); }
  }

  async function review(upload: Upload, decision: "APPROVED" | "REJECTED") {
    setSaving(true); setError(""); setMessage("");
    try { await request(`${base}/uploads/${upload.id}/review`, { method: "POST", body: JSON.stringify({ decision, title: upload.title, alt: upload.alt, caption: upload.caption }) }); setMessage(decision === "APPROVED" ? "Photo approved for private gallery viewing." : "Photo rejected and removed."); await refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Photo could not be reviewed."); }
    finally { setSaving(false); }
  }

  async function revoke(id: string) {
    setSaving(true); setError(""); setMessage("");
    try { await request(`${base}/links/${id}/revoke`, { method: "POST" }); setMessage("Gallery link revoked."); await refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Link could not be revoked."); }
    finally { setSaving(false); }
  }

  async function copyShareLink() {
    try { await navigator.clipboard.writeText(shareUrl); setMessage("Gallery link copied."); }
    catch { setError("Clipboard access is unavailable. Select and copy the link manually."); }
  }

  if (busy && !settings) return <section className={styles.panel} aria-live="polite">Loading gallery settings…</section>;
  if (!settings) return <section className={styles.panel}><h2>Private gallery</h2><p className={styles.error} role="alert">{error}</p><button className={styles.secondary} type="button" onClick={() => void refresh()}>Retry</button></section>;

  return <section className={styles.panel} aria-labelledby="gallery-manager-title">
    <h2 id="gallery-manager-title">Private gallery</h2>
    <p>Guest uploads stay private until an Admin approves them. Public website photos require a separate explicit selection and publication.</p>
    {error && <p className={styles.error} role="alert">{error}</p>}{message && <p className={styles.success} role="status">{message}</p>}
    {shareUrl && <div className={styles.notice}><label>One-time private gallery link<input readOnly value={shareUrl} /></label><div className={styles.actions}><button className={styles.secondary} type="button" onClick={() => void copyShareLink()}>Copy link</button></div></div>}
    <div className={styles.editorForm}>
      <label><span><input type="checkbox" checked={settings.enabled} disabled={saving} onChange={(e) => void saveSettings({ ...settings, enabled: e.target.checked, uploadsAllowed: e.target.checked && settings.uploadsAllowed })} /> Enable private gallery access</span></label>
      <label><span><input type="checkbox" checked={settings.uploadsAllowed} disabled={saving || !settings.enabled} onChange={(e) => void saveSettings({ ...settings, uploadsAllowed: e.target.checked })} /> Allow guests to upload photos</span></label>
      <label><span><input type="checkbox" checked={settings.publicWebsiteEnabled} disabled={saving} onChange={(e) => void saveSettings({ ...settings, publicWebsiteEnabled: e.target.checked })} /> Allow selected approved photos on the public website</span></label>
      <p className={styles.notice}>Every upload is reviewed by an Admin before any guest or public website can see it.</p>
    </div>
    <fieldset className={styles.sectionEditor}><legend>Create a secure gallery link</legend>
      <p>Choose an event album or leave it on all published events for a wedding-wide link. Upload and view permissions are separate. Select only what guests need.</p>
      {publishedEvents.length > 0 && <label>Event album<select value={eventId} onChange={(e) => setEventId(e.target.value)}><option value="">All published events</option>{publishedEvents.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}</select></label>}
      <label><span><input type="checkbox" checked={canUpload} onChange={(e) => setCanUpload(e.target.checked)} /> Guest may upload photos</span></label>
      <label><span><input type="checkbox" checked={canView} onChange={(e) => setCanView(e.target.checked)} /> Guest may view approved photos</span></label>
      <button className={styles.secondary} type="button" disabled={saving || !settings.enabled || (canUpload && !settings.uploadsAllowed) || (!canUpload && !canView)} onClick={() => void createLink()}>Create 30-day link</button>
      {!settings.enabled ? <p>Enable private gallery access to share a link.</p> : canUpload && !settings.uploadsAllowed && <p>Enable guest uploads or remove upload permission from this link.</p>}
    </fieldset>
    <fieldset className={styles.sectionEditor}><legend>Uploaded photos</legend>
      {uploads.length === 0 ? <p>No photos have been uploaded.</p> : <div className={styles.editorForm}>{uploads.map((upload) => <article className={styles.sectionEditor} key={upload.id}>
        {/* The authenticated image endpoint checks the current Admin session and wedding membership. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/api/v1/weddings/${weddingId}/gallery/uploads/${upload.id}/image`} alt={upload.alt || upload.title || "Photo awaiting gallery review"} loading="lazy" style={{ width: "min(100%, 24rem)", height: "auto" }} />
        <p><strong>{upload.title || "Untitled photo"}</strong> · {upload.approvalStatus}{upload.eventId ? ` · ${events.find((item) => item.id === upload.eventId)?.title ?? upload.eventId}` : ""}</p>
        {upload.caption && <p>{upload.caption}</p>}
        {upload.approvalStatus === "PENDING" && <div className={styles.actions}><button className={styles.primary} disabled={saving} type="button" onClick={() => void review(upload, "APPROVED")}>Approve for private gallery</button><button className={styles.danger} disabled={saving} type="button" onClick={() => void review(upload, "REJECTED")}>Reject and delete</button></div>}
        {upload.approvalStatus === "APPROVED" && settings.publicWebsiteEnabled && !websiteGalleryIds.includes(upload.id) && <button className={styles.secondary} type="button" onClick={() => onAddToWebsite({ src: `/api/v1/public/weddings/${slug}/gallery/${upload.id}`, alt: upload.alt, title: upload.title, caption: upload.caption })}>Add to website draft</button>}
      </article>)}</div>}
    </fieldset>
    <fieldset className={styles.sectionEditor}><legend>Share links</legend>
      {links.length === 0 ? <p>No gallery links created.</p> : links.map((link) => <div className={styles.actions} key={link._id}><span>{link.eventId ? events.find((item) => item.id === link.eventId)?.title ?? link.eventId : "All events"} · {link.canUpload ? "upload" : "view only"} · expires {new Date(link.expiresAt).toLocaleDateString()}</span>{link.revokedAt ? <strong>Revoked</strong> : <button className={styles.danger} disabled={saving} type="button" onClick={() => void revoke(link._id)}>Revoke</button>}</div>)}
    </fieldset>
  </section>;
}
