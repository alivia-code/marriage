"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { WebsiteContent, WebsiteTemplateId } from "@/modules/website/website-content";
import { GuestManager } from "./guest-manager";
import { GalleryManager } from "./gallery-manager";
import { PartnerAdminManager } from "./partner-admin-manager";
import { RsvpDashboard } from "./rsvp-dashboard";
import { WeddingProfileManager } from "./wedding-profile-manager";
import { DashboardShell, useWorkspaceSection, type WorkspaceSection } from "./dashboard-shell";
import { DashboardOverview } from "./dashboard-overview";
import styles from "../styles/dashboard.module.css";
import workspace from "../styles/workspace.module.css";

type WeddingSummary = {
  id: string;
  weddingTitle: string;
  slug: string;
  weddingDate: string | null;
  location: { venue?: string; city?: string; state?: string; country?: string };
  websiteVisibility: "HIDDEN" | "PUBLIC";
  role: "ADMIN" | "MANAGER";
};
type Draft = { templateId: WebsiteTemplateId; content: WebsiteContent; updatedAt: string };
type ApiResult<T> = { success: boolean; message?: string; data?: T };

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, headers: { ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers } });
  const result = await response.json() as ApiResult<T>;
  if (!response.ok || !result.success || !result.data) throw new Error(result.message ?? "Request failed. Please try again.");
  return result.data;
}

export function DashboardClient() {
  const router = useRouter();
  const [userName, setUserName] = useState("");
  const [wedding, setWedding] = useState<WeddingSummary | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [workspaceLoaded, setWorkspaceLoaded] = useState(false);
  const [publicationRevision, setPublicationRevision] = useState(0);
  const [ceremonyRequested, setCeremonyRequested] = useState(false);
  const section = useWorkspaceSection(!busy);
  const [visited, setVisited] = useState<Set<WorkspaceSection>>(() => new Set());
  useEffect(() => {
    setVisited((current) => current.has(section) ? current : new Set([...current, section]));
  }, [section]);

  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const auth = await api<{ user: { fullName: string; phoneNumber?: string | null } }>("/api/v1/auth/me");
      setUserName(auth.user.fullName);
      if (!auth.user.phoneNumber) {
        router.replace("/complete-profile");
        return;
      }
      const result = await api<{ wedding: WeddingSummary | null }>("/api/v1/weddings");
      setWedding(result.wedding);
      setWorkspaceLoaded(true);
      if (result.wedding?.role === "ADMIN") {
        const website = await api<{ draft: Draft }>(`/api/v1/weddings/${result.wedding.id}/website/draft`);
        setDraft(website.draft);
      }
    } catch (cause) {
      if (cause instanceof Error && /authentication is required/i.test(cause.message)) router.replace("/login");
      else setError(cause instanceof Error ? cause.message : "Unable to load the dashboard.");
    } finally {
      setBusy(false);
    }
  }, [router]);

  useEffect(() => { void load(); }, [load]);

  async function logout() {
    setSaving(true);
    try {
      await api("/api/v1/auth/logout", { method: "POST" });
      router.replace("/");
      router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not sign out."); }
    finally { setSaving(false); }
  }

  async function createWedding(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const payload = {
      weddingTitle: String(form.get("weddingTitle")),
      brideName: String(form.get("brideName")),
      groomName: String(form.get("groomName")),
      weddingDate: String(form.get("weddingDate") ?? "") || null,
      venue: String(form.get("venue") ?? ""),
      city: String(form.get("city") ?? ""),
      state: String(form.get("state") ?? ""),
      country: String(form.get("country") ?? "India"),
    };
    try {
      await api("/api/v1/weddings", { method: "POST", body: JSON.stringify(payload) });
      setMessage("Wedding workspace created. Your website is still private until you publish it.");
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Wedding could not be created."); }
    finally { setSaving(false); }
  }

  async function saveDraft() {
    if (!wedding || !draft) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const result = await api<{ draft: Draft }>(`/api/v1/weddings/${wedding.id}/website/draft`, {
        method: "PUT", body: JSON.stringify({ templateId: draft.templateId, content: draft.content }),
      });
      setDraft(result.draft);
      setMessage("Draft saved. Public visitors will continue to see the last published version.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Draft could not be saved."); }
    finally { setSaving(false); }
  }

  async function publish() {
    if (!wedding) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const result = await api<{ version: number }>(`/api/v1/weddings/${wedding.id}/website/publish`, { method: "POST" });
      setPublicationRevision((revision) => revision + 1);
      setWedding({ ...wedding, websiteVisibility: "PUBLIC" });
      setMessage(`Published version ${result.version}. It is live at /w/${wedding.slug}.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Website could not be published."); }
    finally { setSaving(false); }
  }

  async function hideWebsite() {
    if (!wedding || !window.confirm("Hide the public wedding website? Its current publication will remain saved.")) return;
    setSaving(true); setError(""); setMessage("");
    try {
      await api(`/api/v1/weddings/${wedding.id}/website/hide`, { method: "POST" });
      setWedding({ ...wedding, websiteVisibility: "HIDDEN" });
      setMessage("Website hidden. The published snapshot is retained and can be published again later.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Website could not be hidden."); }
    finally { setSaving(false); }
  }

  const updateContent = <K extends keyof WebsiteContent>(key: K, value: WebsiteContent[K]) => {
    setDraft((current) => current ? { ...current, content: { ...current.content, [key]: value } } : current);
  };
  const updateInvitation = (key: keyof WebsiteContent["invitation"], value: string) => {
    setDraft((current) => current ? { ...current, content: { ...current.content, invitation: { ...current.content.invitation, [key]: value } } } : current);
  };
  const addEvent = () => {
    if (!draft) return;
    const date = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" });
    updateContent("events", [...draft.content.events, {
      id: crypto.randomUUID(), title: "New wedding event", date, dateLabel: date, startTime: "12:00", endTime: "13:00",
      ceremony: "", venue: draft.content.venue, address: "", description: "", attire: "", note: "", visibility: "PUBLIC",
    }]);
    setCeremonyRequested(true);
  };
  useEffect(() => {
    if (section !== "events" || !ceremonyRequested) return;
    const titles = document.querySelectorAll<HTMLInputElement>("#events input[data-event-title]");
    const frame = requestAnimationFrame(() => {
      titles[titles.length - 1]?.focus();
      setCeremonyRequested(false);
    });
    return () => cancelAnimationFrame(frame);
  }, [section, ceremonyRequested]);

  if (busy) return <main className={styles.dashboardPage} aria-live="polite">Loading your wedding workspace…</main>;

  const venue = wedding ? [wedding.location.venue, wedding.location.city, wedding.location.state].filter(Boolean).join(", ") : "";
  const admin = wedding?.role === "ADMIN" && Boolean(draft);
  const preview = admin ? `/dashboard/website/preview/${wedding!.id}` : undefined;
  const publicUrl = wedding?.websiteVisibility === "PUBLIC" ? `/w/${wedding.slug}` : undefined;
  return (
    <DashboardShell section={section} title={wedding?.weddingTitle ?? (userName || "Wedding workspace")} location={wedding?.location.city ?? ""} admin={admin} preview={preview} publicUrl={publicUrl} signingOut={saving} onSignOut={() => void logout()}>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {message && <p className={styles.success} role="status">{message}</p>}
      {!workspaceLoaded && error && <button className={styles.secondary} type="button" onClick={() => void load()}>Retry workspace</button>}
      {wedding?.role === "MANAGER" && <section className={styles.panel}><h1>{wedding.weddingTitle}</h1><p>You are signed in as a Manager. Editing tools in this workspace require Admin access.</p>{publicUrl && <a href={publicUrl}>Open guest wedding website</a>}</section>}
      {wedding?.role === "ADMIN" && !draft && error && <button className={styles.secondary} type="button" onClick={() => void load()}>Retry workspace</button>}

      {!wedding && workspaceLoaded && <section className={styles.panel} aria-labelledby="create-wedding-title">
        <h1 id="create-wedding-title">Set up your wedding</h1>
        <p>Create your workspace. The public website remains hidden until you publish a version.</p>
        <form className={styles.editorForm} onSubmit={createWedding}>
          <fieldset className={styles.sectionEditor}>
            <legend>Couple and wedding details</legend>
            <div className={styles.grid}>
              <label>Bride&apos;s name (required)<input name="brideName" required maxLength={120} placeholder="Riya Sharma" /></label>
              <label>Groom&apos;s name (required)<input name="groomName" required maxLength={120} placeholder="Aarav Kapoor" /></label>
            </div>
            <label>Workspace title (required)<input name="weddingTitle" required maxLength={160} placeholder="Riya & Aarav's Wedding" /></label>
          </fieldset>
          <fieldset className={styles.sectionEditor}>
            <legend>Date and location</legend>
            <p>All fields in this section are optional. You can fill them in later.</p>
            <div className={styles.grid}>
              <label>Wedding date<input name="weddingDate" type="date" /></label>
              <label>Venue<input name="venue" maxLength={200} placeholder="Lake Palace" /></label>
              <label>City<input name="city" maxLength={100} placeholder="Udaipur" /></label>
              <label>State or region<input name="state" maxLength={100} placeholder="Rajasthan" /></label>
              <label>Country<input name="country" defaultValue="India" maxLength={100} /></label>
            </div>
          </fieldset>
          <button className={styles.primary} disabled={saving} type="submit">{saving ? "Creating…" : "Create wedding workspace"}</button>
        </form>
      </section>}

      {wedding && draft && <>
        <DashboardOverview weddingId={wedding.id} title={wedding.weddingTitle} weddingDate={wedding.weddingDate} venue={venue} role={wedding.role} active={section === "overview"} onAddEvent={() => { addEvent(); window.location.hash = "events"; }} />
        <div id="profile" className={workspace.module} hidden={section !== "profile"}>
        <WeddingProfileManager weddingId={wedding.id} profile={{ weddingTitle: wedding.weddingTitle, weddingDate: wedding.weddingDate, location: wedding.location }} onUpdated={(profile) => setWedding((current) => current ? { ...current, weddingTitle: profile.weddingTitle, weddingDate: profile.weddingDate, location: profile.location } : current)} />
        </div>
        <div className={workspace.module} hidden={section !== "website" && section !== "events"}>
        <section id="website" className={styles.panel} aria-labelledby="website-editor-title">
          <h2 id="website-editor-title">{section === "events" ? "Wedding events" : "Wedding website draft"}</h2>
          <p>Website status: <strong>{wedding.websiteVisibility === "PUBLIC" ? "Published" : "Private draft"}</strong></p>
          <p>Edits remain private until you publish. Required fields are validated before saving and publishing.</p>
          <div className={`${styles.editorForm} ${section === "events" ? workspace.eventsOnly : ""}`}>
            <label>Website visual style
              <select value={draft.templateId} onChange={(e) => setDraft({ ...draft, templateId: e.target.value as WebsiteTemplateId })}>
                <option value="EDITORIAL_ROMANCE">Editorial Romance</option>
                <option value="MODERN_CLASSIC">Modern Classic</option>
                <option value="INDIAN_CONTEMPORARY">Indian Contemporary</option>
                <option value="INTIMATE_CELEBRATION">Intimate Celebration</option>
              </select>
            </label>
            <fieldset className={styles.sectionEditor}><legend>Hero and wedding introduction</legend>
              <div className={styles.grid}>
                <label>Website title<input value={draft.content.couple} maxLength={160} onChange={(e) => updateContent("couple", e.target.value)} /></label>
                <label>Bride&apos;s name<input value={draft.content.bride} maxLength={120} onChange={(e) => updateContent("bride", e.target.value)} /></label>
                <label>Groom&apos;s name<input value={draft.content.groom} maxLength={120} onChange={(e) => updateContent("groom", e.target.value)} /></label>
                <label>Wedding date<input type="date" value={draft.content.date ?? ""} onChange={(e) => updateContent("date", e.target.value || null)} /></label>
                <label>Displayed date<input value={draft.content.dateLabel} maxLength={80} onChange={(e) => updateContent("dateLabel", e.target.value)} /></label>
                <label>Hero phrase<input value={draft.content.heroLine} maxLength={200} onChange={(e) => updateContent("heroLine", e.target.value)} /></label>
                <label>Venue<input value={draft.content.venue} maxLength={200} onChange={(e) => updateContent("venue", e.target.value)} /></label>
                <label>Location<input value={draft.content.location} maxLength={160} onChange={(e) => updateContent("location", e.target.value)} /></label>
              </div>
              <label>Introduction<textarea value={draft.content.invitation.copy} maxLength={1500} onChange={(e) => updateInvitation("copy", e.target.value)} /></label>
              <label>Invitation host line<input value={draft.content.invitation.hostLine} maxLength={500} onChange={(e) => updateInvitation("hostLine", e.target.value)} /></label>
            </fieldset>

            <fieldset className={styles.sectionEditor}><legend>Couple&apos;s story</legend>
              {draft.content.story.map((story, index) => <div className={styles.sectionEditor} key={`story-${index}`}>
                <label>Chapter title<input value={story.title} onChange={(e) => updateContent("story", draft.content.story.map((s, i) => i === index ? { ...s, title: e.target.value } : s))} /></label>
                <div className={styles.grid}>
                  <label>Date<input value={story.date} onChange={(e) => updateContent("story", draft.content.story.map((s, i) => i === index ? { ...s, date: e.target.value } : s))} /></label>
                  <label>Place<input value={story.place} onChange={(e) => updateContent("story", draft.content.story.map((s, i) => i === index ? { ...s, place: e.target.value } : s))} /></label>
                </div>
                <label>Story<textarea value={story.copy} onChange={(e) => updateContent("story", draft.content.story.map((s, i) => i === index ? { ...s, copy: e.target.value } : s))} /></label>
                <label>Short note<input value={story.note} onChange={(e) => updateContent("story", draft.content.story.map((s, i) => i === index ? { ...s, note: e.target.value } : s))} /></label>
                <label>Chapter photograph (optional)
                  <select value={draft.content.gallery.some((photo) => photo.src === story.photoSrc) ? story.photoSrc : ""} onChange={(e) => updateContent("story", draft.content.story.map((chapter, i) => i === index ? { ...chapter, photoSrc: e.target.value || undefined } : chapter))}>
                    <option value="">No photograph</option>
                    {draft.content.gallery.map((photo) => <option key={photo.src} value={photo.src}>{photo.title || photo.alt}</option>)}
                  </select>
                </label>
                {draft.content.gallery.filter((photo) => photo.src === story.photoSrc).slice(0, 1).map((photo) => {
                  const uploadId = photo.src.startsWith(`/api/v1/public/weddings/${wedding.slug}/gallery/`) ? photo.src.split("/").at(-1) : null;
                  // eslint-disable-next-line @next/next/no-img-element
                  return <img key={photo.src} className={styles.chapterPhoto} alt={photo.alt} src={uploadId ? `/api/v1/weddings/${wedding.id}/gallery/uploads/${uploadId}/image` : photo.src} />;
                })}
                <button className={styles.danger} type="button" onClick={() => updateContent("story", draft.content.story.filter((_, i) => i !== index))}>Remove chapter</button>
              </div>)}
              <button className={styles.secondary} type="button" onClick={() => updateContent("story", [...draft.content.story, { date: "", place: "", title: "New chapter", copy: "", note: "" }])}>Add story chapter</button>
              <p>To use an uploaded photo here, approve it in Private gallery and add it to the website draft. Save the draft to preview it, then publish when ready.</p>
            </fieldset>

            <fieldset id="events" data-events-editor className={styles.sectionEditor}><legend>Wedding events</legend>
              {draft.content.events.map((event, index) => <div className={styles.sectionEditor} key={event.id}>
                <div className={styles.grid}>
                  <label>Event title<input data-event-title value={event.title} onChange={(e) => updateContent("events", draft.content.events.map((item, i) => i === index ? { ...item, title: e.target.value } : item))} /></label>
                  <label>Website visibility<select value={event.visibility} onChange={(e) => updateContent("events", draft.content.events.map((item, i) => i === index ? { ...item, visibility: e.target.value as "PUBLIC" | "PRIVATE" } : item))}><option value="PUBLIC">Show on public website</option><option value="PRIVATE">Invitation only</option></select></label>
                  <label>Ceremony label<input value={event.ceremony} onChange={(e) => updateContent("events", draft.content.events.map((item, i) => i === index ? { ...item, ceremony: e.target.value } : item))} /></label>
                  <label>Date<input type="date" value={event.date} onChange={(e) => updateContent("events", draft.content.events.map((item, i) => i === index ? { ...item, date: e.target.value, dateLabel: e.target.value } : item))} /></label>
                  <label>Start time<input type="time" value={event.startTime} onChange={(e) => updateContent("events", draft.content.events.map((item, i) => i === index ? { ...item, startTime: e.target.value } : item))} /></label>
                  <label>End time<input type="time" value={event.endTime} onChange={(e) => updateContent("events", draft.content.events.map((item, i) => i === index ? { ...item, endTime: e.target.value } : item))} /></label>
                  <label>Venue<input value={event.venue} onChange={(e) => updateContent("events", draft.content.events.map((item, i) => i === index ? { ...item, venue: e.target.value } : item))} /></label>
                  <label>Address<input value={event.address} onChange={(e) => updateContent("events", draft.content.events.map((item, i) => i === index ? { ...item, address: e.target.value } : item))} /></label>
                  <label>Attire<input value={event.attire} onChange={(e) => updateContent("events", draft.content.events.map((item, i) => i === index ? { ...item, attire: e.target.value } : item))} /></label>
                  <label>Additional note<input value={event.note} onChange={(e) => updateContent("events", draft.content.events.map((item, i) => i === index ? { ...item, note: e.target.value } : item))} /></label>
                </div>
                <label>Description<textarea value={event.description} onChange={(e) => updateContent("events", draft.content.events.map((item, i) => i === index ? { ...item, description: e.target.value } : item))} /></label>
                <button className={styles.danger} type="button" onClick={() => updateContent("events", draft.content.events.filter((_, i) => i !== index))}>Remove event</button>
              </div>)}
              <button className={styles.secondary} type="button" onClick={addEvent}>Add event</button>
            </fieldset>

            <fieldset className={styles.sectionEditor}><legend>Venue, RSVP and song information</legend>
              <label>Venue story<textarea value={draft.content.venueStory} onChange={(e) => updateContent("venueStory", e.target.value)} /></label>
              <label>Venue address<textarea value={draft.content.venueAddress} onChange={(e) => updateContent("venueAddress", e.target.value)} /></label>
              <div className={styles.grid}>
                <label>RSVP deadline<input value={draft.content.rsvpDeadline} onChange={(e) => updateContent("rsvpDeadline", e.target.value)} /></label>
                <label>Concierge phone<input type="tel" value={draft.content.conciergePhone} onChange={(e) => updateContent("conciergePhone", e.target.value)} /></label>
              </div>
              <p className={styles.notice}>Guest RSVP and song suggestions are available through approved invitation links. Gallery access is managed below.</p>
            </fieldset>
            <fieldset className={styles.sectionEditor}><legend>Music playlist</legend>
              {draft.content.songs.map((song, index) => <div className={styles.sectionEditor} key={`${song.title}-${index}`}>
                <div className={styles.grid}>
                  <label>Song title<input value={song.title} onChange={(e) => updateContent("songs", draft.content.songs.map((item, i) => i === index ? { ...item, title: e.target.value } : item))} /></label>
                  <label>Film or album<input value={song.film} onChange={(e) => updateContent("songs", draft.content.songs.map((item, i) => i === index ? { ...item, film: e.target.value } : item))} /></label>
                </div>
                <button className={styles.danger} type="button" onClick={() => updateContent("songs", draft.content.songs.filter((_, i) => i !== index))}>Remove song</button>
              </div>)}
              <button className={styles.secondary} type="button" onClick={() => updateContent("songs", [...draft.content.songs, { title: "New song", film: "", suggestedBy: "Couple", votes: 0 }])}>Add playlist song</button>
            </fieldset>
            <fieldset className={styles.sectionEditor}><legend>Public website gallery</legend>
              <p>Only approved photos explicitly added here are included when you publish the website.</p>
              {draft.content.gallery.length ? draft.content.gallery.map((photo, index) => <div className={styles.sectionEditor} key={photo.src}><p>{photo.title || `Photo ${index + 1}`}</p><label>Alternative text<input required maxLength={300} value={photo.alt} onChange={(e) => updateContent("gallery", draft.content.gallery.map((item, itemIndex) => itemIndex === index ? { ...item, alt: e.target.value } : item))} /></label><div className={styles.actions}><button className={styles.danger} type="button" onClick={() => updateContent("gallery", draft.content.gallery.filter((_, itemIndex) => itemIndex !== index))}>Remove from website draft</button></div></div>) : <p>No photos are selected for the public website.</p>}
            </fieldset>
            <div className={styles.actions} data-editor-actions>
              <button className={styles.secondary} disabled={saving} onClick={() => void saveDraft()} type="button">{saving ? "Saving…" : "Save draft"}</button>
              <button className={styles.primary} disabled={saving} onClick={() => void publish()} type="button">{saving ? "Working…" : wedding.websiteVisibility === "PUBLIC" ? "Publish new version" : "Publish website"}</button>
              {wedding.websiteVisibility === "PUBLIC" && <button className={styles.danger} disabled={saving} onClick={() => void hideWebsite()} type="button">Hide public website</button>}
            </div>
          </div>
        </section>
        </div>
        <div id="guests" className={workspace.module} hidden={section !== "guests" && section !== "add-guest" && section !== "invitations"}>
        {(visited.has("guests") || visited.has("add-guest") || visited.has("invitations")) && <GuestManager weddingId={wedding.id} publicationRevision={publicationRevision} />}
        </div>
        <div id="rsvp" className={workspace.module} hidden={section !== "rsvp"}>
        {section === "rsvp" && <RsvpDashboard weddingId={wedding.id} />}
        </div>
        <div id="partner" className={workspace.module} hidden={section !== "partner"}>
        {visited.has("partner") && <PartnerAdminManager weddingId={wedding.id} />}
        </div>
        <div id="gallery" className={workspace.module} hidden={section !== "gallery"}>
        {visited.has("gallery") && <GalleryManager weddingId={wedding.id} slug={wedding.slug} publicationRevision={publicationRevision} events={draft.content.events.map((event) => ({ id: event.id, title: event.title }))} websiteGalleryIds={draft.content.gallery.map((photo) => photo.src.split("/").at(-1) ?? "")} onAddToWebsite={(entry) => updateContent("gallery", [...draft.content.gallery, entry])} />}
        </div>
      </>}
    </DashboardShell>
  );
}
