"use client";

import { useRouter } from "next/navigation";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { websiteDateLabel, websiteDraftUpdateContentSchema, type WebsiteContent, type WebsiteTemplateId } from "@/modules/website/website-content";
import { maxPhotoUpload, photoUrl, type PersonalizationFields, type PhotoSlot, type WeddingPhotos } from "@/modules/website/personalization";
import { GuestManager } from "./guest-manager";
import { PartnerAdminManager } from "./partner-admin-manager";
import { RsvpDashboard } from "./rsvp-dashboard";
import { WeddingProfileManager } from "./wedding-profile-manager";
import { DashboardShell, plannerSections, useWorkspaceSection, type WorkspaceSection } from "./dashboard-shell";
import { WeddingOnboarding } from "./wedding-onboarding";
import { PhotoPicker } from "./wedding-personalization";
import { workspaceApi as api, type WeddingSummary, type WorkspaceAccount } from "../workspace-api";
import { DashboardOverview } from "./dashboard-overview";
import { EventsCalendar } from "./events-calendar";
import { WeddingChecklist } from "@/modules/tasks/components/wedding-checklist";
import { WeddingBudget } from "@/modules/budget/components/wedding-budget";
import styles from "../styles/dashboard.module.css";
import workspace from "../styles/workspace.module.css";
import editor from "../styles/website-editor.module.css";

type Draft = { templateId: WebsiteTemplateId; content: WebsiteContent; personalization: PersonalizationFields; updatedAt: string };
const editorSections = { cover: "Cover & theme", story: "Love story", couple: "Meet the couple", guest: "Guest details" } as const;
type EditorSection = keyof typeof editorSections;
const editorTabs = Object.entries(editorSections) as [EditorSection, string][];

function draftPayload(draft: Draft, includePersonalization = true) {
  const content: Partial<WebsiteContent> = { ...draft.content };
  delete content.events;
  return JSON.stringify({ templateId: draft.templateId, content, ...(includePersonalization ? { personalization: draft.personalization } : {}) });
}

export function DashboardClient({ budgetPage = false }: { budgetPage?: boolean }) {
  const router = useRouter();
  const [account, setAccount] = useState<WorkspaceAccount | null>(null);
  const [wedding, setWedding] = useState<WeddingSummary | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const savedDraft = useRef<Draft | null>(null);
  const [busy, setBusy] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [workspaceLoaded, setWorkspaceLoaded] = useState(false);
  const [publicationRevision, setPublicationRevision] = useState(0);
  const [ceremonyRequested, setCeremonyRequested] = useState(false);
  const [editorSection, setEditorSection] = useState<EditorSection>("cover");
  const [photos, setPhotos] = useState<WeddingPhotos | null>(null);
  const [photoError, setPhotoError] = useState("");
  const [photoAttempt, setPhotoAttempt] = useState(0);
  const [photoSaving, setPhotoSaving] = useState<PhotoSlot | null>(null);
  const [editorError, setEditorError] = useState("");
  const [editorMessage, setEditorMessage] = useState("");
  const requestedSection = useWorkspaceSection(!busy, budgetPage);
  const section = wedding?.role === "MANAGER" && !plannerSections.includes(requestedSection) ? "overview" : requestedSection;
  const [visited, setVisited] = useState<Set<WorkspaceSection>>(() => new Set());
  useEffect(() => {
    setVisited((current) => current.has(section) ? current : new Set([...current, section]));
  }, [section]);

  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const auth = await api<{ user: WorkspaceAccount }>("/api/v1/auth/me");
      setAccount(auth.user);
      if (!auth.user.phoneNumber) {
        router.replace("/complete-profile");
        return;
      }
      const result = await api<{ wedding: WeddingSummary | null }>("/api/v1/weddings");
      setWedding(result.wedding);
      setWorkspaceLoaded(true);
      if (result.wedding?.role === "ADMIN") {
        const website = await api<{ draft: Draft }>(`/api/v1/weddings/${result.wedding.id}/website/draft`);
        savedDraft.current = website.draft;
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

  const photoEndpoint = wedding && wedding.role === "ADMIN" ? `/api/v1/weddings/${wedding.id}/personalization` : null;
  const needPhotos = section === "website" && Boolean(photoEndpoint) && photos === null;
  useEffect(() => {
    if (!needPhotos || !photoEndpoint) return;
    const controller = new AbortController();
    setPhotoError("");
    void api<{ photos: WeddingPhotos }>(photoEndpoint, { signal: controller.signal, cache: "no-store" }).then((result) => {
      if (!controller.signal.aborted) setPhotos(result.photos);
    }).catch((cause) => {
      if (!controller.signal.aborted) setPhotoError(cause instanceof Error ? cause.message : "Could not load the photos.");
    });
    return () => controller.abort();
  }, [needPhotos, photoEndpoint, photoAttempt]);

  async function logout() {
    setSaving(true);
    try {
      await api("/api/v1/auth/logout", { method: "POST" });
      router.replace("/");
      router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not sign out."); }
    finally { setSaving(false); }
  }

  async function updatePhoto(slot: PhotoSlot, file: File | null) {
    if (!photoEndpoint || !photos || photoSaving || saving) return;
    setEditorMessage("");
    setPhotoError("");
    if (file && file.size > maxPhotoUpload) {
      setPhotoError("Choose a photo no larger than 3 MB.");
      return;
    }
    setPhotoSaving(slot);
    try {
      const { photo } = await api<{ photo: string | null }>(`${photoEndpoint}?slot=${slot}`, file
        ? { method: "PUT", body: file, headers: { "Content-Type": file.type } }
        : { method: "DELETE" });
      setPhotos((current) => ({ ...current, [slot]: photo ?? undefined }));
      setEditorMessage(file ? "Photo saved to the draft." : "Photo removed from the draft.");
    } catch (cause) { setPhotoError(cause instanceof Error ? cause.message : "The photo could not be saved."); }
    finally { setPhotoSaving(null); }
  }

  async function runEditorAction(action: "save" | "preview" | "publish") {
    if (!wedding || !draft || saving || photoSaving) return;
    setSaving(true); setEditorError(""); setEditorMessage("");
    try {
      if (draftPayload(draft) !== draftPayload(savedDraft.current ?? draft)) {
        const payload = draftPayload(draft, JSON.stringify(draft.personalization) !== JSON.stringify(savedDraft.current?.personalization));
        const validation = websiteDraftUpdateContentSchema.safeParse(JSON.parse(payload).content);
        const field = validation.error?.issues[0]?.path[0];
        if (!validation.success) {
          setEditorSection(field === "story" ? "story" : field === "bride" || field === "groom" ? "couple" : field === "songs" || field === "venueStory" || field === "venueAddress" ? "guest" : "cover");
          throw new Error(field === "couple" ? "Enter a website title." : field === "bride" || field === "groom" ? "Enter both names in Meet the Couple." :
            field === "story" ? "Check the chapter titles and lengths in Love Story." : field === "songs" ? "Enter a title for each playlist song." : "Check the fields in this section before saving.");
        }
        const saved = await api<{ draft: Draft }>(`/api/v1/weddings/${wedding.id}/website/draft`, { method: "PUT", body: payload });
        savedDraft.current = saved.draft;
        setDraft(saved.draft);
      }
      if (action === "preview") router.push(`/dashboard/website/preview/${wedding.id}`);
      if (action === "publish") {
        const result = await api<{ version: number }>(`/api/v1/weddings/${wedding.id}/website/publish`, { method: "POST" });
        setPublicationRevision((revision) => revision + 1);
        setWedding({ ...wedding, websiteVisibility: "PUBLIC" });
        setEditorMessage(`Published version ${result.version}. Guests can now see this version.`);
      }
      if (action === "save") setEditorMessage("Draft saved. Guests still see the last published version.");
    } catch (cause) { setEditorError(cause instanceof Error ? cause.message : "The website could not be saved."); }
    finally { setSaving(false); }
  }

  async function hideWebsite() {
    if (!wedding || !window.confirm("Hide the public wedding website? Its current publication will remain saved.")) return;
    setSaving(true); setEditorError(""); setEditorMessage("");
    try {
      await api(`/api/v1/weddings/${wedding.id}/website/hide`, { method: "POST" });
      setWedding({ ...wedding, websiteVisibility: "HIDDEN" });
      setEditorMessage("Website hidden. Your draft is ready to publish again anytime.");
    } catch (cause) { setEditorError(cause instanceof Error ? cause.message : "Website could not be hidden."); }
    finally { setSaving(false); }
  }

  const updateContent = <K extends keyof WebsiteContent>(key: K, value: WebsiteContent[K]) => {
    setEditorError(""); setEditorMessage("");
    setDraft((current) => current ? { ...current, content: { ...current.content, [key]: value } } : current);
  };
  const updateInvitation = (key: keyof WebsiteContent["invitation"], value: string) => {
    setEditorError(""); setEditorMessage("");
    setDraft((current) => current ? { ...current, content: { ...current.content, invitation: { ...current.content.invitation, [key]: value } } } : current);
  };
  const updatePersonalization = (key: keyof PersonalizationFields, value: string) => {
    setEditorError(""); setEditorMessage("");
    setDraft((current) => current ? { ...current, personalization: { ...current.personalization, [key]: value } } : current);
  };
  function updateDate(date: string | null) {
    setEditorError(""); setEditorMessage("");
    setDraft((current) => {
      if (!current) return current;
      const { content } = current;
      const dateLabel = !content.dateLabel || content.dateLabel === websiteDateLabel(content.date) ? websiteDateLabel(date) : content.dateLabel;
      return { ...current, content: { ...content, date, dateLabel } };
    });
  }
  const editorPhoto = (slot: PhotoSlot, label: string) => <div className={editor.photoControls}>
    <div className={editor.photo} data-slot={slot}>
      {photos?.[slot] ? <Image src={photoUrl(photos[slot])} alt={label} fill unoptimized /> : <span>{photos ? "No photo added" : "Photo preview"}</span>}
    </div>
    <div className={editor.photoActions}>
      <PhotoPicker slot={slot} photo={photos?.[slot]} disabled={saving || !photos || Boolean(photoSaving)} busy={photoSaving === slot}
        onChange={(key, file) => void updatePhoto(key, file)} buttonClassName={styles.secondary} removeClassName={editor.remove} />
      <small>JPEG, PNG or WebP · up to 3 MB</small>
    </div>
  </div>;
  function confirmBudgetNavigation() {
    if (!draft || !savedDraft.current || draftPayload(draft) === draftPayload(savedDraft.current)) return true;
    return window.confirm("You have unsaved Website Builder changes. Open Budget and discard those edits?");
  }
  if (busy) return <main className={styles.dashboardPage} aria-live="polite">Loading your wedding workspace…</main>;

  if (!wedding && workspaceLoaded && account) return <WeddingOnboarding account={account} />;

  const venue = wedding ? [wedding.location.venue, wedding.location.city, wedding.location.state].filter(Boolean).join(", ") : "";
  const admin = wedding?.role === "ADMIN";
  const preview = admin && draft && section !== "website" ? `/dashboard/website/preview/${wedding!.id}` : undefined;
  const publicUrl = wedding?.websiteVisibility === "PUBLIC" ? `/w/${wedding.slug}` : undefined;
  return (
    <DashboardShell section={section} budgetPage={budgetPage} title={wedding?.weddingTitle ?? (account?.fullName || "Wedding workspace")} location={wedding?.location.city ?? ""} admin={admin} hasWedding={Boolean(wedding)} preview={preview} publicUrl={publicUrl} showRecoveryCode={Boolean(account?.phoneNumber && !account.email)} signingOut={saving} onSignOut={() => void logout()} confirmBudgetNavigation={confirmBudgetNavigation}>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {!workspaceLoaded && error && <button className={styles.secondary} type="button" onClick={() => void load()}>Retry workspace</button>}
      {wedding?.role === "ADMIN" && !draft && error && <button className={styles.secondary} type="button" onClick={() => void load()}>Retry workspace</button>}

      {wedding && <>
        {admin && section === "overview" && (!wedding.weddingDate || !wedding.location.city?.trim() || !wedding.location.venue?.trim()) && <p className={styles.notice}>Your wedding details are incomplete. <a href="#profile">Add the date, city and main venue</a>.</p>}
        {section === "overview" && wedding.setupPending && <a className={`${workspace.secondary} ${workspace.resume}`} href={`/dashboard/personalize/${wedding.id}`}>Continue Wedding Setup</a>}
        {section === "overview" && <DashboardOverview weddingId={wedding.id} title={wedding.weddingTitle} weddingDate={wedding.weddingDate}
          venue={venue} role={wedding.role} onAddEvent={() => { setCeremonyRequested(true); window.location.hash = "events"; }} />}
        {section === "events" && <EventsCalendar weddingId={wedding.id} weddingDate={wedding.weddingDate}
          defaultVenue={wedding.location.venue || draft?.content.venue || ""} openAdd={ceremonyRequested}
          onAddOpened={() => setCeremonyRequested(false)} onEventsChange={(events) => updateContent("events", events)} />}
        {section === "tasks" && <WeddingChecklist key={wedding.id} weddingId={wedding.id} />}
        {section === "budget" && <WeddingBudget key={wedding.id} weddingId={wedding.id} />}
        <div id="guests" className={workspace.module} hidden={section !== "guests" && section !== "add-guest" && section !== "invitations"}>
        {(visited.has("guests") || visited.has("add-guest") || visited.has("invitations")) && <GuestManager
          weddingId={wedding.id} publicationRevision={publicationRevision} canApproveInvitations={admin} published={Boolean(publicUrl)}
          openGuestForm={section === "add-guest"} openInvitations={section === "invitations"}
        />}
        </div>
        <div id="rsvp" className={workspace.module} hidden={section !== "rsvp"}>
        {section === "rsvp" && <RsvpDashboard weddingId={wedding.id} />}
        </div>
        {admin && <div id="partner" className={workspace.module} hidden={section !== "partner"}>
        {visited.has("partner") && <PartnerAdminManager weddingId={wedding.id} />}
        </div>}
      </>}
      {wedding && draft && admin && <>
        <div id="profile" className={workspace.module} hidden={section !== "profile" && section !== "venue"}>
        <WeddingProfileManager weddingId={wedding.id} setupPending={wedding.setupPending} profile={{ weddingTitle: wedding.weddingTitle, weddingDate: wedding.weddingDate, location: wedding.location }} onUpdated={(profile) => setWedding((current) => current ? { ...current, weddingTitle: profile.weddingTitle, weddingDate: profile.weddingDate, location: profile.location } : current)} />
        </div>
        <div className={workspace.module} hidden={section !== "website"}>
        <section id="website" className={`${styles.panel} ${editor.builder}`} aria-labelledby="website-editor-title">
          <div className={editor.title}><h1 id="website-editor-title">Wedding Website Builder</h1>
            <span className={editor.badge}>{wedding.websiteVisibility === "PUBLIC" ? "Published" : "Private draft"}</span>
            {wedding.websiteVisibility === "PUBLIC" && <button className={editor.remove} disabled={saving || Boolean(photoSaving)} onClick={() => void hideWebsite()} type="button">Hide public website</button>}
          </div>
          <p>Customize your website, preview the draft, then publish when it’s ready for guests.</p>
          <div className={editor.toolbar}>
            <div className={editor.actions} data-editor-actions>
              <button className={styles.secondary} disabled={saving || Boolean(photoSaving)} onClick={() => void runEditorAction("save")} type="button">Save draft</button>
              <button className={styles.secondary} disabled={saving || Boolean(photoSaving)} onClick={() => void runEditorAction("preview")} type="button">Preview draft</button>
              <button className={styles.primary} disabled={saving || Boolean(photoSaving)} onClick={() => void runEditorAction("publish")} type="button">{wedding.websiteVisibility === "PUBLIC" ? "Publish new version" : "Publish website"}</button>
            </div>
            <div className={editor.feedback} aria-live="polite">
              {saving ? "Working…" : photoSaving ? "Saving photo…" : <>
                {editorMessage && <span>{editorMessage}</span>}
                {draftPayload(draft) !== draftPayload(savedDraft.current ?? draft) ? <span>Unsaved changes</span> : !editorMessage && <span>Draft saved</span>}
              </>}
            </div>
            {editorError && <p className={styles.error} role="alert">{editorError}</p>}
          </div>
          <div className={editor.sectionNav} role="group" aria-label="Website sections">
            {editorTabs.map(([id, label]) => <button key={id} type="button" aria-pressed={editorSection === id} aria-controls={`website-${id}`} onClick={() => setEditorSection(id)}>{label}</button>)}
          </div>
          {(editorSection === "cover" || editorSection === "couple") && (!photos || photoError) && <div className={editor.photoStatus}>
            {photoError ? <><p className={styles.error} role="alert">{photoError}</p>{!photos && <button type="button" className={styles.secondary} onClick={() => setPhotoAttempt((value) => value + 1)}>Retry photos</button>}</> : <p role="status">Loading photo previews…</p>}
          </div>}
          <div className={`${styles.editorForm} ${editor.fields}`}>
            <fieldset className={editor.group} id="website-cover" hidden={editorSection !== "cover"} disabled={saving}>
            <legend>Cover &amp; theme</legend>
            <div className={editor.fieldGroup}>
            <h2>Couple photo</h2>
            <p className={editor.hint}>This is the main framed photo on your website. A landscape photo works best.</p>
            {editorPhoto("couple", "Couple photo preview")}
            </div>
            <label>Website theme
              <select value={draft.templateId} onChange={(e) => {
                setEditorError(""); setEditorMessage("");
                setDraft({ ...draft, templateId: e.target.value as WebsiteTemplateId });
              }}>
                <option value="EDITORIAL_ROMANCE">Editorial Romance</option>
                <option value="MODERN_CLASSIC">Modern Classic</option>
                <option value="INDIAN_CONTEMPORARY">Indian Contemporary</option>
                <option value="INTIMATE_CELEBRATION">Intimate Celebration</option>
              </select>
            </label>
              <div className={styles.grid}>
                <label>Website title<input value={draft.content.couple} maxLength={160} required placeholder="Ananya & Aarav" onChange={(e) => updateContent("couple", e.target.value)} /></label>
                <label>Wedding date<input type="date" value={draft.content.date ?? ""} max="9999-12-31" onChange={(e) => updateDate(e.target.value || null)} /></label>
                <label>Date as shown on the website<input value={draft.content.dateLabel} maxLength={80} placeholder="April 10, 2033" onChange={(e) => updateContent("dateLabel", e.target.value)} /></label>
                <label>Photo caption (optional)<input value={draft.content.heroLine} maxLength={200} placeholder="Together forever" onChange={(e) => updateContent("heroLine", e.target.value)} /></label>
                <label>Venue<input value={draft.content.venue} maxLength={200} onChange={(e) => updateContent("venue", e.target.value)} /></label>
                <label>Location<input value={draft.content.location} maxLength={160} onChange={(e) => updateContent("location", e.target.value)} /></label>
              </div>
              <label>Introduction<textarea value={draft.content.invitation.copy} maxLength={1500} onChange={(e) => updateInvitation("copy", e.target.value)} /></label>
              <label>Invitation host line<input value={draft.content.invitation.hostLine} maxLength={500} onChange={(e) => updateInvitation("hostLine", e.target.value)} /></label>
            </fieldset>

            <fieldset className={editor.group} id="website-story" hidden={editorSection !== "story"} disabled={saving}><legend>Love story</legend>
              <p className={editor.hint}>This appears at the start of the Our Story section. Chapters are optional.</p>
              <label>Story title (optional)<input value={draft.personalization.storyTitle} maxLength={120} placeholder="The chai that started it all" onChange={(e) => updatePersonalization("storyTitle", e.target.value)} /></label>
              <label>Story description (optional)<textarea value={draft.personalization.storyDescription} maxLength={1500} placeholder="Share how you met, a favourite memory, or what brought you here." onChange={(e) => updatePersonalization("storyDescription", e.target.value)} /></label>
              <div className={editor.fieldGroup}><h2>Story chapters</h2>{!draft.content.story.length && <p className={editor.hint}>Add a chapter for each moment you want to share.</p>}</div>
              {draft.content.story.map((story, index) => <div className={styles.sectionEditor} key={`story-${index}`}>
                <label>Chapter title<input value={story.title} maxLength={120} required onChange={(e) => updateContent("story", draft.content.story.map((s, i) => i === index ? { ...s, title: e.target.value } : s))} /></label>
                <div className={styles.grid}>
                  <label>Date<input value={story.date} maxLength={80} onChange={(e) => updateContent("story", draft.content.story.map((s, i) => i === index ? { ...s, date: e.target.value } : s))} /></label>
                  <label>Place<input value={story.place} maxLength={100} onChange={(e) => updateContent("story", draft.content.story.map((s, i) => i === index ? { ...s, place: e.target.value } : s))} /></label>
                </div>
                <label>Story<textarea value={story.copy} maxLength={2000} onChange={(e) => updateContent("story", draft.content.story.map((s, i) => i === index ? { ...s, copy: e.target.value } : s))} /></label>
                <label>Short note<input value={story.note} maxLength={200} onChange={(e) => updateContent("story", draft.content.story.map((s, i) => i === index ? { ...s, note: e.target.value } : s))} /></label>
                <label>Chapter photograph (optional)
                  <select value={draft.content.artwork.some((photo) => photo.src === story.photoSrc) ? story.photoSrc : ""} onChange={(e) => updateContent("story", draft.content.story.map((chapter, i) => i === index ? { ...chapter, photoSrc: e.target.value || undefined } : chapter))}>
                    <option value="">No photograph</option>
                    {draft.content.artwork.map((photo) => <option key={photo.src} value={photo.src}>{photo.title || photo.alt}</option>)}
                  </select>
                </label>
                {draft.content.artwork.filter((photo) => photo.src === story.photoSrc).slice(0, 1).map((photo) => {
                  // eslint-disable-next-line @next/next/no-img-element
                  return <img key={photo.src} className={styles.chapterPhoto} alt={photo.alt} src={photo.src} />;
                })}
                <button className={styles.danger} type="button" onClick={() => updateContent("story", draft.content.story.filter((_, i) => i !== index))}>Remove chapter</button>
              </div>)}
              <button className={styles.secondary} type="button" disabled={draft.content.story.length >= 12} onClick={() => updateContent("story", [...draft.content.story, { date: "", place: "", title: "", copy: "", note: "" }])}>Add story chapter</button>
            </fieldset>

            <fieldset className={editor.group} id="website-couple" hidden={editorSection !== "couple"} disabled={saving}><legend>Meet the couple</legend>
              <p className={editor.hint}>These profiles appear side by side on your website. Square portraits work best.</p>
              <div className={editor.partnerGrid}>
                {(["bride", "groom"] as const).map((slot) => <div key={slot} className={editor.partner}>
                  <h2>{slot === "bride" ? "The Bride" : "The Groom"}</h2>
                  {editorPhoto(slot, `${slot} portrait preview`)}
                  <label>{slot === "bride" ? "Bride’s name" : "Groom’s name"}<input value={draft.content[slot]} required maxLength={120} onChange={(e) => updateContent(slot, e.target.value)} /></label>
                  <label>Occupation (optional)<input value={draft.personalization[`${slot}Occupation`]} maxLength={120} placeholder="For example, architect" onChange={(e) => updatePersonalization(`${slot}Occupation`, e.target.value)} /></label>
                  <label>Personal message (optional)<textarea value={draft.personalization[`${slot}Message`]} maxLength={600} placeholder="Share a few words about your partner." onChange={(e) => updatePersonalization(`${slot}Message`, e.target.value)} /></label>
                </div>)}
              </div>
            </fieldset>

            <fieldset className={editor.group} id="website-guest" hidden={editorSection !== "guest"} disabled={saving}><legend>Guest details</legend>
              <h2>Wedding events</h2>
              <p>Manage your celebration schedule in <a href="#events">Events &amp; Calendar</a>. Preview shows the full schedule. After publication, guests see the events on their personal invitation.</p>
              <h2>Venue and RSVP</h2>
              <label>Venue story<textarea value={draft.content.venueStory} maxLength={3000} onChange={(e) => updateContent("venueStory", e.target.value)} /></label>
              <label>Venue address<textarea value={draft.content.venueAddress} maxLength={500} onChange={(e) => updateContent("venueAddress", e.target.value)} /></label>
              <div className={styles.grid}>
                <label>RSVP deadline<input value={draft.content.rsvpDeadline} maxLength={80} onChange={(e) => updateContent("rsvpDeadline", e.target.value)} /></label>
                <label>Concierge phone<input type="tel" value={draft.content.conciergePhone} maxLength={32} onChange={(e) => updateContent("conciergePhone", e.target.value)} /></label>
              </div>
              <p className={styles.notice}>Guest RSVP and song suggestions are available through approved invitation links.</p>
              <h2>Music playlist</h2>
              {draft.content.songs.map((song, index) => <div className={styles.sectionEditor} key={index}>
                <div className={styles.grid}>
                  <label>Song title<input value={song.title} maxLength={160} required onChange={(e) => updateContent("songs", draft.content.songs.map((item, i) => i === index ? { ...item, title: e.target.value } : item))} /></label>
                  <label>Film or album<input value={song.film} maxLength={120} onChange={(e) => updateContent("songs", draft.content.songs.map((item, i) => i === index ? { ...item, film: e.target.value } : item))} /></label>
                </div>
                <button className={styles.danger} type="button" onClick={() => updateContent("songs", draft.content.songs.filter((_, i) => i !== index))}>Remove song</button>
              </div>)}
              <button className={styles.secondary} type="button" disabled={draft.content.songs.length >= 100} onClick={() => updateContent("songs", [...draft.content.songs, { title: "", film: "", suggestedBy: "Couple", votes: 0 }])}>Add playlist song</button>
            </fieldset>
          </div>
        </section>
        </div>
      </>}
    </DashboardShell>
  );
}
