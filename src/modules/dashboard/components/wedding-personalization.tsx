"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { personalizationFields, photoUrl, type PersonalizationFields, type PhotoSlot, type WeddingPersonalization } from "@/modules/website/personalization";
import { saveWeddingPhoto, workspaceApi } from "../workspace-api";
import { SetupIcon } from "./wedding-setup-frame";
import styles from "../styles/wedding-personalization.module.css";

type Action = "finish" | "skip" | "back" | "exit";
const profile = "/dashboard#profile";
const photoTypes = "image/jpeg,image/png,image/webp";
const photoLabels = { couple: "couple", bride: "bride’s", groom: "groom’s" };
const steps = ["Wedding Details", "Personalization", "Complete"];

function SetupShell({ step, children, onExit, disabled }: { step: 2 | 3; children: ReactNode; onExit?: () => void; disabled?: boolean }) {
  return <div className={styles.page}>
    <header className={styles.header}>
      <div className={styles.headerRow}>
        <span className={styles.brand}>Make My Marriage <small>Concierge</small></span>
        {onExit && <button className={styles.textButton} onClick={onExit} disabled={disabled} type="button"><SetupIcon name="bookmark_border" /> Save &amp; Exit</button>}
      </div>
    </header>
    <main className={step === 3 ? styles.complete : styles.main}>
      <div className={styles.progress}>
        <p>Step {step} of 3 <span aria-hidden="true">·</span> {steps[step - 1]}</p>
        <div aria-hidden="true">{steps.map((name, index) => <span key={name} data-done={index < step} />)}</div>
      </div>
      {children}
    </main>
  </div>;
}

function SectionHeading({ number, id, title, description }: { number: string; id: string; title: string; description: string }) {
  return <div className={styles.sectionHeading}>
    <span className={styles.number} aria-hidden="true">{number}</span>
    <div><h2 id={id}>{title}</h2><p>{description}</p></div>
  </div>;
}

export function PhotoPicker({ slot, photo, disabled, busy, onChange, buttonClassName = styles.secondary, removeClassName = styles.textButton }: {
  slot: PhotoSlot; photo?: string; disabled: boolean; busy: boolean; onChange: (slot: PhotoSlot, file: File | null) => void;
  buttonClassName?: string; removeClassName?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const label = photoLabels[slot];
  function select(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (file) onChange(slot, file);
  }
  return <>
    <input ref={input} type="file" accept={photoTypes} onChange={select} hidden aria-label={`Select ${label} photo`} disabled={disabled} />
    <button className={buttonClassName} disabled={disabled} onClick={() => input.current?.click()} type="button">
      <SetupIcon name="photo_camera" />{busy ? "Saving photo…" : photo ? "Replace Photo" : "Choose Photo"}<span className={styles.srOnly}> for {slot === "couple" ? "the couple" : `the ${slot}`}</span>
    </button>
    {photo && <button className={removeClassName} disabled={disabled} onClick={() => onChange(slot, null)} type="button">
      <SetupIcon name="delete_outline" />Remove<span className={styles.srOnly}> {label} photo</span>
    </button>}
  </>;
}

export function WeddingPersonalizationForm({ weddingId, accountId, bride, groom, initial, editing }: {
  weddingId: string; accountId: string; bride: string; groom: string; initial: WeddingPersonalization; editing: boolean;
}) {
  const router = useRouter();
  const [fields, setFields] = useState(initial.fields);
  const [photos, setPhotos] = useState(initial.photos);
  const [names, setNames] = useState({ bride, groom });
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState<Action | PhotoSlot | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const errorRef = useRef<HTMLParagraphElement>(null);
  const inFlight = useRef(false);
  const storageKey = `wedding-personalization:${accountId}:${weddingId}`;
  const original = JSON.stringify(initial.fields);
  const endpoint = `/api/v1/weddings/${weddingId}/personalization`;
  const disabled = !ready || Boolean(busy);

  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? "null");
      const parsed = personalizationFields.safeParse(saved?.fields);
      if (saved?.original === original && parsed.success) setFields(parsed.data);
    } catch { /* Local restore is optional. */ }
    setReady(true);
  }, [original, storageKey]);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);

  function update(key: keyof PersonalizationFields, value: string) {
    const next = { ...fields, [key]: value };
    setFields(next);
    try { sessionStorage.setItem(storageKey, JSON.stringify({ original, fields: next })); } catch { /* Save still works. */ }
  }

  async function save(action: Action) {
    if (disabled || inFlight.current) return;
    inFlight.current = true;
    setBusy(action); setError(""); setMessage("");
    const complete = !editing && (action === "finish" || action === "skip");
    try {
      const editedNames = editing && (names.bride !== bride || names.groom !== groom);
      if (editedNames && (!names.bride.trim() || !names.groom.trim())) throw new Error("Enter both names before saving.");
      await workspaceApi(endpoint, { method: "PATCH", body: JSON.stringify({ fields, complete, ...(editedNames ? { names } : {}) }) });
      try { sessionStorage.removeItem(storageKey); } catch { /* Server state is already saved. */ }
      const target = complete ? `/dashboard/personalize/${weddingId}?complete=1` : action === "exit" && !editing ? "/dashboard" : profile;
      router.push(target);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your details could not be saved. Please try again.");
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }

  async function changePhoto(slot: PhotoSlot, file: File | null) {
    if (disabled || inFlight.current) return;
    setError(""); setMessage("");
    inFlight.current = true;
    setBusy(slot);
    try {
      const { photo } = await saveWeddingPhoto(weddingId, slot, file);
      setPhotos((previous) => ({ ...previous, [slot]: photo ?? undefined }));
      setMessage(file ? "Photo saved to your draft." : "Photo removed from your draft.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The photo could not be saved. Please try again.");
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save("finish");
  }

  const picker = (slot: PhotoSlot) => <PhotoPicker slot={slot} photo={photos[slot]} disabled={disabled} busy={busy === slot} onChange={(key, file) => void changePhoto(key, file)} />;
  const alert = error && <p className={styles.error} ref={errorRef} role="alert" tabIndex={-1}>{error}</p>;

  return <SetupShell step={2} disabled={disabled} onExit={() => void save("exit")}>
    <div className={styles.intro}>
      <h1>Let&apos;s Make It Personal</h1>
      <p>Add a favourite photo, share how you met, and introduce yourselves to your guests. Every detail is optional.</p>
    </div>
    {alert}
    <form className={styles.form} method="post" onSubmit={submit}>
      <section className={styles.panel} aria-labelledby="personal-cover">
        <SectionHeading number="01" title="Your Favourite Photograph" description="The cover photo for your wedding website." id="personal-cover" />
        <div className={styles.cover}>
          <div className={styles.coverPhoto}>
            {photos.couple ? <Image alt="Your wedding cover photo" src={photoUrl(photos.couple)} fill unoptimized /> : <SetupIcon name="photo_library" />}
          </div>
          <div className={styles.coverControls}>
            <p className={styles.eyebrow}>Feature Cover</p>
            <p>{photos.couple ? "Cover photo added" : "Add a photo of you together."}</p>
            <p className={styles.hint}>JPEG, PNG or WebP up to 3 MB.</p>
            {picker("couple")}
          </div>
        </div>
        {message && <p className={styles.status} role="status">{message}</p>}
      </section>

      <section className={styles.panel} aria-labelledby="personal-story">
        <SectionHeading number="02" title="Our Love Story" description="A story only the two of you can tell." id="personal-story" />
        <label className={styles.field}>Story title (optional)
          <input value={fields.storyTitle} maxLength={120} placeholder="How forever began" onChange={(event) => update("storyTitle", event.target.value)} disabled={!ready || Boolean(busy)} />
        </label>
        <label className={styles.field}>Your narrative (optional)
          <textarea value={fields.storyDescription} rows={5} maxLength={1500} placeholder="Tell your guests how you met and what brought you here." onChange={(event) => update("storyDescription", event.target.value)} disabled={!ready || Boolean(busy)} />
        </label>
        <p className={styles.counter}>{fields.storyDescription.length} / 1,500 characters</p>
      </section>

      <section className={styles.panel} aria-labelledby="personal-couple">
        <SectionHeading number="03" title="Meet the Couple" description="Add individual portraits and a few words about each other." id="personal-couple" />
        <div className={styles.partners}>
          {(["bride", "groom"] as const).map((slot) => <div className={styles.partner} key={slot}>
            <div className={styles.partnerHeading}>
              <div className={styles.portrait}>
                {photos[slot] ? <Image alt="" src={photoUrl(photos[slot])} fill unoptimized /> : <SetupIcon name="person" />}
              </div>
              <div><p className={styles.eyebrow}>{slot === "bride" ? "The Bride" : "The Groom"}</p><h3>{names[slot] || (slot === "bride" ? "Bride" : "Groom")}</h3></div>
            </div>
            <div className={styles.portraitActions}>{picker(slot)}</div>
            {editing && <label className={styles.field}>{slot === "bride" ? "Bride’s name" : "Groom’s name"}
              <input value={names[slot]} maxLength={120} required disabled={disabled} onChange={(event) => setNames({ ...names, [slot]: event.target.value })} />
            </label>}
            <label className={styles.field}>Occupation (optional)
              <input maxLength={120} value={fields[`${slot}Occupation`]} onChange={(event) => update(`${slot}Occupation`, event.target.value)} disabled={!ready || Boolean(busy)} />
            </label>
            <label className={styles.field}>A note about {slot === "bride" ? names.groom || "the groom" : names.bride || "the bride"} (optional)
              <textarea rows={3} maxLength={600} value={fields[`${slot}Message`]} onChange={(event) => update(`${slot}Message`, event.target.value)} disabled={!ready || Boolean(busy)} />
            </label>
          </div>)}
        </div>
      </section>
      <p className={styles.privacy}><SetupIcon name="lock" /> Your photos and details stay in the draft until you publish.</p>
      <div className={styles.actions}>
        <button className={styles.textButton} type="button" disabled={disabled} onClick={() => void save("back")}><SetupIcon name="arrow_back" /> Back</button>
        {!editing && <button className={styles.secondary} type="button" disabled={disabled} onClick={() => void save("skip")}>Skip for Now</button>}
        <button className={styles.primary} type="submit" disabled={disabled}>{busy === "finish" ? "Saving…" : editing ? "Save Personalization" : "Finish"} <SetupIcon name="arrow_forward" /></button>
      </div>
    </form>
  </SetupShell>;
}

export function WeddingSetupComplete({ weddingId, title, personalization }: { weddingId: string; title: string; personalization: WeddingPersonalization }) {
  const { photos, fields } = personalization;
  const overview = [
    { label: "Couple photo", done: Boolean(photos.couple) },
    { label: "Love story", done: Boolean(fields.storyTitle || fields.storyDescription) },
    { label: "Couple profiles", done: Boolean(photos.bride || photos.groom || fields.brideOccupation || fields.groomOccupation || fields.brideMessage || fields.groomMessage) },
  ];
  return <SetupShell step={3}>
    <article className={styles.completionCard}>
      <span className={styles.completionMark}><SetupIcon name="check_circle" /></span>
      <p className={styles.eyebrow}>Setup Complete</p>
      <h1>You&apos;re All Set!</h1>
      <p>Your wedding workspace is ready. Preview your wedding website or head to your dashboard.</p>
      <div className={styles.weddingCard}>
        {photos.couple && <Image src={photoUrl(photos.couple)} alt="" width={48} height={48} unoptimized />}
        <strong>{title}</strong>
      </div>
      {overview.some(({ done }) => done) && <ul className={styles.summary}>{overview.map(({ label, done }) => done && <li key={label}><SetupIcon name="check" />{label} saved</li>)}</ul>}
      <div className={styles.completeActions}>
        <a className={styles.primary} href={`/dashboard/website/preview/${weddingId}`}>Preview Wedding Website <SetupIcon name="arrow_forward" /></a>
        <a className={styles.secondary} href="/dashboard"><SetupIcon name="space_dashboard" /> Go to Dashboard</a>
      </div>
      <a className={styles.textButton} href={`/dashboard/personalize/${weddingId}?edit=1`}><SetupIcon name="arrow_back" /> Edit Personalization</a>
    </article>
  </SetupShell>;
}
