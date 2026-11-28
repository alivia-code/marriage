"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { z } from "zod";
import { maxPhotoUpload } from "@/modules/website/personalization";
import { saveWeddingPhoto, workspaceApi, type WorkspaceAccount } from "../workspace-api";
import { PhotoPicker } from "./wedding-personalization";
import { SetupIcon, WeddingSetupFrame } from "./wedding-setup-frame";
import styles from "../styles/wedding-setup.module.css";

const fields = [
  { id: "brideName", label: "Bride’s full name", hint: "Required", icon: "favorite", placeholder: "Riya Sharma", limit: 120 },
  { id: "groomName", label: "Groom’s full name", hint: "Required", icon: "sentiment_satisfied", placeholder: "Aarav Kapoor", limit: 120 },
  { id: "weddingDate", label: "Wedding date", hint: "Required", icon: "calendar_today" },
  { id: "location", label: "Wedding city", hint: "Required", icon: "location_on", placeholder: "Udaipur, India", limit: 302 },
  { id: "venue", label: "Main wedding venue", hint: "Required", icon: "location_city", placeholder: "Lakeside Pavilion", limit: 200 },
] as const;

const emptyDraft = { brideName: "", groomName: "", weddingDate: "", location: "", venue: "" };
type SetupDraft = typeof emptyDraft;
const dateFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const weddingDateSchema = z.iso.date();
const invalidDateMessage = "Enter a valid wedding date with a four-digit year.";
const firstName = (name: string) => name.trim().split(/\s+/, 1)[0];

const regionNames = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
const countryNames = new Set(["uk", "usa", "uae"]);
for (const first of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
  for (const second of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
    const name = regionNames.of(first + second);
    if (name) countryNames.add(name.toLowerCase());
  }
}

function parseLocation(value: string) {
  const parts = value.split(",").map((part) => part.trim());
  const [city = "", region = "", ...countryParts] = parts;
  // Keep existing city/region entries and recognize country names in the second position.
  if (parts.length === 2 && countryNames.has(region.toLowerCase())) {
    return { city, state: "", country: region };
  }
  return { city, state: region, country: countryParts.join(", ") };
}

export function WeddingOnboarding({ account }: { account: WorkspaceAccount }) {
  const router = useRouter();
  const draftKey = `wedding-setup:${account.id}`;
  const [draft, setDraft] = useState(emptyDraft);
  const [errors, setErrors] = useState<Partial<Record<keyof SetupDraft, string>>>({});
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [createdId, setCreatedId] = useState<string>();
  const [photo, setPhoto] = useState<{ file: File; url: string }>();
  const [photoError, setPhotoError] = useState("");
  const inFlight = useRef(false);
  const validDate = weddingDateSchema.safeParse(draft.weddingDate);
  const hasInvalidDate = draft.weddingDate !== "" && !validDate.success;
  const dateError = hasInvalidDate ? invalidDateMessage : errors.weddingDate;

  useEffect(() => {
    try {
      const stored = JSON.parse(sessionStorage.getItem(draftKey) ?? "null") as Partial<SetupDraft> | null;
      if (stored) setDraft({ ...emptyDraft, ...Object.fromEntries(fields.flatMap(({ id }) => typeof stored[id] === "string" ? [[id, stored[id]]] : [])) });
    } catch {
      // Setup still works when browser storage is unavailable.
    }
  }, [draftKey]);

  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);

  function selectPhoto(file: File | null) {
    setPhotoError("");
    if (file && file.size > maxPhotoUpload) {
      setPhotoError("Choose a photo no larger than 3 MB.");
      return;
    }
    if (file && !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setPhotoError("Choose a JPEG, PNG or WebP photo.");
      return;
    }
    setPhoto(file ? { file, url: URL.createObjectURL(file) } : undefined);
  }

  function saveForLater() {
    try {
      sessionStorage.setItem(draftKey, JSON.stringify(draft));
      setMessage(photo ? "Details saved in this tab. Choose your photo again when you return."
        : "Draft saved in this tab. You can finish setup later in the same tab.");
    } catch {
      setMessage("This browser could not save your draft.");
    }
  }

  async function createWedding(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    setError("");
    setPhotoError("");
    setMessage("");
    const brideName = draft.brideName.trim();
    const groomName = draft.groomName.trim();
    const venue = draft.venue.trim();
    const { city, state, country } = parseLocation(draft.location);
    const fieldErrors: typeof errors = {};
    if (!brideName) fieldErrors.brideName = "Enter the bride’s full name.";
    if (!groomName) fieldErrors.groomName = "Enter the groom’s full name.";
    if (!validDate.success) fieldErrors.weddingDate = hasInvalidDate ? invalidDateMessage : "Enter the wedding date.";
    if (!city) fieldErrors.location = "Enter the wedding city.";
    if ([city, state, country].some((part) => part.length > 100)) fieldErrors.location = "Use up to 100 characters each for the city, region and country.";
    if (!venue) fieldErrors.venue = "Enter the main wedding venue.";
    setErrors(fieldErrors);
    const invalidField = fields.find(({ id }) => fieldErrors[id]);
    if (invalidField || !validDate.success) {
      if (invalidField) event.currentTarget.querySelector<HTMLInputElement>(`#wedding-setup-${invalidField.id}`)?.focus();
      return;
    }

    inFlight.current = true;
    setSaving(true);
    let weddingId = createdId;
    try {
      if (!weddingId) {
        const names = [firstName(brideName), firstName(groomName)].map((name) => name.slice(0, 70));
        const { wedding } = await workspaceApi<{ wedding: { id: string } }>("/api/v1/weddings", {
          method: "POST",
          body: JSON.stringify({ weddingTitle: `${names.join(" & ")}’s Wedding`, brideName, groomName, weddingDate: validDate.data, venue, city, state, country }),
        });
        weddingId = wedding.id;
        setCreatedId(weddingId);
        try { sessionStorage.removeItem(draftKey); } catch { /* The workspace is already saved. */ }
      }
      if (photo) await saveWeddingPhoto(weddingId, "couple", photo.file);
      router.replace(`/dashboard/personalize/${weddingId}`);
    } catch (cause) {
      if (weddingId) setPhotoError(`Your wedding was created. ${cause instanceof Error ? cause.message : "The photo could not be saved."} Retry, replace, or remove the selected photo to continue.`);
      else setError(cause instanceof Error ? cause.message : "Wedding could not be created. Please try again.");
      inFlight.current = false;
      setSaving(false);
    }
  }

  const previewNames = [firstName(draft.brideName), firstName(draft.groomName)].filter(Boolean).join(" & ");
  const previewDate = validDate.success ? dateFormat.format(new Date(`${validDate.data}T00:00:00Z`)) : null;
  const fieldMessages = { ...errors, weddingDate: dateError };

  return <WeddingSetupFrame name={account.fullName} onboarding showRecoveryCode={Boolean(account.phoneNumber && !account.email)}>
    <main className={styles.onboarding}>
      <div className={styles.intro}>
        <p className={styles.eyebrow}>Bespoke Bridal Atelier</p>
        <h1>Let&apos;s Begin Your Wedding Story</h1>
        <p>Enter your names, wedding date, city and main venue. Set the time and venue for each ceremony in Events &amp; Calendar.</p>
      </div>
      <div className={styles.setupGrid}>
        <form className={styles.form} method="post" onSubmit={(event) => void createWedding(event)}>
          <div className={styles.formAccent} aria-hidden="true" />
          {fields.map((field) => <div className={styles.formField} key={field.id}>
            <label htmlFor={`wedding-setup-${field.id}`} className={styles.fieldLabel}>{field.label}<span>{field.hint}</span></label>
            <div className={styles.inputWrap}>
              <SetupIcon name={field.icon} />
              <input id={`wedding-setup-${field.id}`} name={field.id} type={field.id === "weddingDate" ? "date" : "text"}
                required={field.hint === "Required"} disabled={saving || Boolean(createdId)}
                maxLength={"limit" in field ? field.limit : undefined}
                max={field.id === "weddingDate" ? "9999-12-31" : undefined}
                placeholder={"placeholder" in field ? field.placeholder : undefined}
                aria-invalid={fieldMessages[field.id] ? true : undefined}
                aria-describedby={fieldMessages[field.id] ? `wedding-error-${field.id}` : field.id === "location" ? "wedding-location-hint" : undefined}
                onInvalid={field.id === "weddingDate" ? (event) => {
                  const message = event.currentTarget.validity.valueMissing ? "Enter the wedding date." : invalidDateMessage;
                  setErrors((current) => ({ ...current, weddingDate: message }));
                } : undefined}
                value={draft[field.id]} onChange={(event) => {
                  const value = event.target.value;
                  setDraft((current) => ({ ...current, [field.id]: value }));
                  setErrors((current) => ({ ...current, [field.id]: undefined }));
                  setMessage("");
                }} />
            </div>
            {field.id === "location" && <small id="wedding-location-hint" className={styles.fieldHint}>Use city, country or city, region, country.</small>}
            {fieldMessages[field.id] && <p id={`wedding-error-${field.id}`} className={styles.error} role="alert">{fieldMessages[field.id]}</p>}
          </div>)}
          <fieldset className={styles.couplePhotoField}>
            <legend>Couple photo <span>(optional)</span></legend>
            <small className={styles.fieldHint}>JPEG, PNG or WebP, up to 3 MB.</small>
            <div className={styles.couplePhotoActions}>
              <PhotoPicker slot="couple" photo={photo?.url} disabled={saving} busy={saving && Boolean(photo)}
                onChange={(_, file) => selectPhoto(file)} />
            </div>
            {photoError && <p className={styles.error} role="alert">{photoError}</p>}
          </fieldset>
          {error && <p className={styles.error} role="alert">{error}</p>}
          <button className={styles.primary} type="submit" disabled={saving}>{saving ? "Saving…" : createdId ? "Continue Wedding Setup" : "Create My Wedding"}</button>
          {!createdId && <button className={styles.saveLater} type="button" onClick={saveForLater} disabled={saving}>Save &amp; finish later</button>}
          {message && <p className={styles.notice} role="status">{message}</p>}
        </form>
        <aside className={styles.preview} aria-labelledby="setup-preview-title">
          <h2 id="setup-preview-title" className={styles.eyebrow}>Live Dream Preview</h2>
          <div className={styles.invitation}>
            <div className={styles.previewPhoto}>
              <Image src={photo?.url ?? "/wedding-setup/venue.jpg"} alt={photo ? "Selected couple photo" : ""} fill
                unoptimized={Boolean(photo)} sizes="(max-width: 760px) 80vw, 380px" />
              <span>The Royal Celebration</span>
            </div>
            <span className={styles.avatar}><SetupIcon name="local_florist" /></span>
            <p className={styles.eyebrow}>Together with families</p>
            <p className={styles.previewNames}>{previewNames || "Your names"}</p>
            <p className={styles.previewDetail}><SetupIcon name="calendar_today" />{previewDate || "Your wedding date"}</p>
            <p className={styles.previewDetail}><SetupIcon name="location_on" />{draft.location.trim() || "Your wedding location"}</p>
            {draft.venue.trim() && <p className={styles.previewDetail}><SetupIcon name="location_city" />{draft.venue.trim()}</p>}
            <p className={styles.saveDate}>Save Our Date</p>
          </div>
          <p className={styles.privacy}><SetupIcon name="lock" />Your wedding website stays private until you publish it.</p>
        </aside>
      </div>
    </main>
  </WeddingSetupFrame>;
}
