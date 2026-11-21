"use client";

import Image from "next/image";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import type { WebsiteContent, WeddingEvent, WeddingImage } from "../website-content";
import { getWeddingMonogram } from "../wedding-monogram";
import styles from "../styles/public-wedding-homepage.module.css";

type Theme = "editorial-romance" | "modern-classic" | "indian-contemporary" | "intimate-celebration";
type WeddingControls = { openInvitation: () => void };

const WeddingControlsContext = createContext<WeddingControls | null>(null);

const themeOptions: { id: Theme; label: string }[] = [
  { id: "editorial-romance", label: "Editorial Romance" },
  { id: "modern-classic", label: "Modern Classic" },
  { id: "indian-contemporary", label: "Indian Contemporary" },
  { id: "intimate-celebration", label: "Intimate Celebration" },
];

function useWeddingControls() {
  const controls = useContext(WeddingControlsContext);
  if (!controls) throw new Error("Wedding controls must be used inside WeddingSiteShell.");
  return controls;
}

export function WeddingSiteShell({ children, content, initialTheme = "editorial-romance", preview }: { children: ReactNode; content: WebsiteContent; initialTheme?: Theme; preview?: boolean }) {
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [invitationOpen, setInvitationOpen] = useState(false);
  const [invitationMode, setInvitationMode] = useState<"seal" | "card">("seal");
  const [unsealed, setUnsealed] = useState(false);
  const modalRef = useRef<HTMLDivElement>(null);

  const openInvitation = useCallback(() => {
    setUnsealed(false);
    setInvitationOpen(true);
  }, []);

  const closeInvitation = useCallback(() => setInvitationOpen(false), []);

  useEffect(() => {
    if (!invitationOpen) return;
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeInvitation();
      if (event.key !== "Tab" || !modalRef.current) return;
      const focusable = modalRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);
    modalRef.current?.querySelector<HTMLElement>("button")?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      previousFocus?.focus();
    };
  }, [closeInvitation, invitationOpen]);

  return (
    <WeddingControlsContext.Provider value={{ openInvitation }}>
      <div className={styles.site} data-theme={theme} data-wedding-site>
        {children}
        <div id="wedding-themes" className={styles.themeSwitcher} aria-label="Wedding themes">
          <span className={styles.themeSwitcherLabel}>
            <span className="material-symbols-outlined" aria-hidden="true">palette</span>
            <span>Atelier Theme:</span>
          </span>
          <div className={styles.themeButtons} role="group" aria-label="Choose a visual theme">
            {themeOptions.map((option) => (
              <button
                className={theme === option.id ? styles.themeButtonActive : styles.themeButton}
                key={option.id}
                onClick={() => setTheme(option.id)}
                aria-pressed={theme === option.id}
                type="button"
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        {preview && <p className={styles.previewNotice}>Private draft preview</p>}
        {invitationOpen && (
          <div
            className={styles.modalBackdrop}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) closeInvitation();
            }}
          >
            <div
              aria-labelledby="invitation-title"
              aria-modal="true"
              className={styles.invitationDialog}
              ref={modalRef}
              role="dialog"
              tabIndex={-1}
            >
              <button className={styles.modalClose} onClick={closeInvitation} type="button" aria-label="Close invitation">
                <span className="material-symbols-outlined" aria-hidden="true">close</span>
              </button>
              <p className={styles.eyebrow}>A royal invitation</p>
              <h2 id="invitation-title">{content.invitation.title || content.couple}</h2>
              <p className={styles.modalIntro}>{content.invitation.hostLine}</p>
              <div className={styles.invitationTabs} role="group" aria-label="Invitation presentation">
                <button
                  aria-pressed={invitationMode === "seal"}
                  className={invitationMode === "seal" ? styles.invitationTabActive : styles.invitationTab}
                  onClick={() => { setInvitationMode("seal"); setUnsealed(false); }}
                  type="button"
                >
                  Wax seal envelope
                </button>
                <button
                  aria-pressed={invitationMode === "card"}
                  className={invitationMode === "card" ? styles.invitationTabActive : styles.invitationTab}
                  onClick={() => { setInvitationMode("card"); setUnsealed(false); }}
                  type="button"
                >
                  Letterpress card
                </button>
              </div>
              <div className={`${styles.invitationArtwork} ${invitationMode === "card" ? styles.invitationCardMode : ""}`}>
                {invitationMode === "seal" && (
                  <button
                    aria-label={unsealed ? "Invitation opened" : "Open the invitation seal"}
                    className={`${styles.waxSeal} ${unsealed ? styles.waxSealOpened : ""}`}
                    disabled={unsealed}
                    onClick={() => setUnsealed(true)}
                    type="button"
                  >
                    {getWeddingMonogram(content)}
                  </button>
                )}
                <p className={styles.invitationNames}>{content.invitation.title || content.couple}</p>
                <p>{content.invitation.location}</p>
                <p>{content.dateLabel}</p>
                {invitationMode === "seal" && !unsealed && <span className={styles.sealHint}>Tap the seal to open</span>}
              </div>
              <p className={styles.modalMessage}>{content.invitation.copy}</p>
              <div className={styles.modalActions}>
                <button className={styles.primaryButton} onClick={closeInvitation} type="button">Enter celebration website</button>
                {unsealed && <button className={styles.secondaryButton} onClick={() => setUnsealed(false)} type="button">Reseal</button>}
              </div>
            </div>
          </div>
        )}
      </div>
    </WeddingControlsContext.Provider>
  );
}

export function InvitationTrigger({ children, className }: { children: ReactNode; className: string }) {
  const { openInvitation } = useWeddingControls();
  return <button className={className} onClick={openInvitation} type="button">{children}</button>;
}

const sectionLinks = [
  { href: "#story", label: "Our Story" },
  { href: "#itinerary", label: "Ceremonial Itinerary" },
  { href: "#gallery", label: "Gallery" },
  { href: "#rsvp", label: "Solemn RSVP" },
];

export function SiteHeader({ content }: { content: WebsiteContent }) {
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    if (!menuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [menuOpen]);

  const closeMenu = () => setMenuOpen(false);
  return (
    <>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <a className={styles.brand} href="#hero" aria-label={`${content.couple}, back to the beginning`}>
            <span className={styles.brandMonogram}>{getWeddingMonogram(content)}</span>
            <span className={styles.brandText}>
              <span className={styles.brandNames}>{content.couple}</span>
              <span className={styles.brandPlace}>{content.location} {content.date ? `· ${new Date(`${content.date}T12:00:00Z`).getUTCFullYear()}` : ""}</span>
            </span>
          </a>
          <nav className={styles.desktopNav} aria-label="Main navigation">
            {sectionLinks.map((link) => <a href={link.href} key={link.href}>{link.label}</a>)}
          </nav>
          <div className={styles.headerActions}>
            <InvitationTrigger className={styles.headerInvite}>
              <span className="material-symbols-outlined" aria-hidden="true">mail</span>
              <span>View Invitation</span>
            </InvitationTrigger>
            <button
              aria-controls="wedding-navigation"
              aria-expanded={menuOpen}
              aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
              className={`${styles.menuButton} ${menuOpen ? styles.menuButtonOpen : ""}`}
              onClick={() => setMenuOpen((open) => !open)}
              type="button"
            >
              <span />
              <span />
              <span />
            </button>
          </div>
        </div>
      </header>
      <div className={`${styles.drawerBackdrop} ${menuOpen ? styles.drawerBackdropOpen : ""}`} onClick={closeMenu} aria-hidden="true" />
      <aside
        aria-label="Wedding navigation"
        aria-hidden={!menuOpen}
        className={`${styles.drawer} ${menuOpen ? styles.drawerOpen : ""}`}
        id="wedding-navigation"
        inert={!menuOpen}
      >
        <div className={styles.drawerHeading}>
          <div>
            <span className={styles.scriptText}>{content.couple}</span>
            <p>{[content.venue, content.location].filter(Boolean).join(", ")}</p>
          </div>
          <button aria-label="Close navigation menu" className={styles.drawerClose} onClick={closeMenu} type="button">
            <span className="material-symbols-outlined" aria-hidden="true">close</span>
          </button>
        </div>
        <nav className={styles.drawerLinks} aria-label="Wedding sections">
          {[
            { href: "#hero", label: "The Beginning" },
            { href: "#story", label: "Our Journey" },
            { href: "#itinerary", label: "Ceremonial Itinerary" },
            { href: "#sangeet", label: "Sangeet Jukebox" },
            { href: "#venue", label: content.venue || "Wedding venue" },
            { href: "#gallery", label: "Fine Art Gallery" },
            { href: "#rsvp", label: "Solemn RSVP" },
            { href: "#wedding-themes", label: "Visual Themes" },
          ].map((link, index) => (
            <a href={link.href} onClick={closeMenu} key={link.href}>
              <span>{link.label}</span><span className={styles.drawerIndex}>{String(index + 1).padStart(2, "0")}</span>
            </a>
          ))}
        </nav>
        <div className={styles.drawerShortcuts}>
          <p className={styles.eyebrow}>Atelier shortcuts</p>
          <InvitationTrigger className={styles.shortcutButton}>
            <span><span className="material-symbols-outlined" aria-hidden="true">mail</span> Royal Seal Invitation</span>
            <span className="material-symbols-outlined" aria-hidden="true">arrow_forward</span>
          </InvitationTrigger>
          <p className={styles.unavailableNote}>This invitation website is for wedding guests.</p>
        </div>
      </aside>
    </>
  );
}

export function GalleryGrid({ images }: { images: readonly WeddingImage[] }) {
  const [activeImage, setActiveImage] = useState<WeddingImage | null>(null);
  const lightboxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!activeImage) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActiveImage(null);
      if (event.key !== "Tab" || !lightboxRef.current) return;
      const focusable = lightboxRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])');
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", closeOnEscape);
    lightboxRef.current?.querySelector<HTMLElement>("button")?.focus();
    return () => { document.body.style.overflow = previousOverflow; document.removeEventListener("keydown", closeOnEscape); previousFocus?.focus(); };
  }, [activeImage]);

  return (
    <>
      <div className={styles.galleryGrid}>
        {images.map((image, index) => (
          <article className={styles.galleryCard} key={`${image.src}-${index}`}>
            <button className={styles.galleryImageButton} onClick={() => setActiveImage(image)} type="button" aria-label={`Preview ${image.title || image.alt}`}>
              <span className={styles.galleryImage}>
                <Image alt={image.alt} fill sizes="(max-width: 600px) 90vw, (max-width: 900px) 45vw, (max-width: 1280px) 30vw, 380px" src={image.src} unoptimized={image.src.startsWith("/api/")} />
                <span className={styles.galleryImageOverlay} aria-hidden="true">
                  <span className="material-symbols-outlined">visibility</span>
                  <span>Expand</span>
                </span>
              </span>
            </button>
            {(image.title || image.caption) && <div className={styles.galleryCaption}>
              {image.title && <h3>{image.title}</h3>}
              {image.caption && <p>{image.caption}</p>}
            </div>}
          </article>
        ))}
      </div>
      {images.length > 0 && <p className={styles.unavailableNote}>Photos selected by the couple for their public wedding website.</p>}
      {activeImage && (
        <div className={styles.lightbox} onMouseDown={(event) => { if (event.target === event.currentTarget) setActiveImage(null); }}>
          <div aria-labelledby="lightbox-title" aria-modal="true" className={styles.lightboxDialog} ref={lightboxRef} role="dialog" tabIndex={-1}>
            <button aria-label="Close image preview" className={styles.lightboxClose} onClick={() => setActiveImage(null)} type="button">
              <span className="material-symbols-outlined" aria-hidden="true">close</span>
            </button>
            <div className={styles.lightboxImage}>
              <Image alt={activeImage.alt} fill sizes="90vw" src={activeImage.src} priority unoptimized={activeImage.src.startsWith("/api/")} />
            </div>
            <h2 id="lightbox-title">{activeImage.title || activeImage.alt}</h2>
            <p>{activeImage.caption}</p>
          </div>
        </div>
      )}
    </>
  );
}

function toIcsDate(date: string, time: string) {
  return `${date.replaceAll("-", "")}T${time.replace(":", "")}00`;
}

function escapeIcsText(value: string) {
  return value.replaceAll("\\", "\\\\").replaceAll(";", "\\;").replaceAll(",", "\\,").replaceAll("\n", "\\n");
}

export function AddToCalendarLink({ event, couple }: { event: WeddingEvent; couple: string }) {
  const eventUid = event.id.replace(/[^A-Za-z0-9-]/g, "");
  const coupleSlug = couple.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const content = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Make My Marriage//Wedding Itinerary//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VTIMEZONE",
    "TZID:Asia/Kolkata",
    "BEGIN:STANDARD",
    "DTSTART:19700101T000000",
    "TZOFFSETFROM:+0530",
    "TZOFFSETTO:+0530",
    "TZNAME:IST",
    "END:STANDARD",
    "END:VTIMEZONE",
    "BEGIN:VEVENT",
    `UID:${eventUid}@makemymarriage.com`,
    `DTSTAMP:${new Date().toISOString().replaceAll("-", "").replaceAll(":", "").replace(/\.\d{3}Z$/, "Z")}`,
    `DTSTART;TZID=Asia/Kolkata:${toIcsDate(event.date, event.startTime)}`,
    `DTEND;TZID=Asia/Kolkata:${toIcsDate(event.date, event.endTime)}`,
    `SUMMARY:${escapeIcsText(event.title)}`,
    `LOCATION:${escapeIcsText(event.venue)}`,
    `DESCRIPTION:${escapeIcsText(event.description)}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
  return (
    <a className={styles.eventSecondaryButton} download={`${event.id}-${coupleSlug || "wedding"}.ics`} href={`data:text/calendar;charset=utf-8,${encodeURIComponent(content)}`}>
      <span className="material-symbols-outlined" aria-hidden="true">calendar_month</span> Add to Calendar
    </a>
  );
}

export function CopyConciergeButton({ phone }: { phone: string }) {
  const [message, setMessage] = useState("");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(phone);
      setMessage("Contact number copied.");
    } catch {
      setMessage("Clipboard access is unavailable. Please note the number shown above.");
    }
  };
  return (
    <div className={styles.copyConciergeWrap}>
      <button className={styles.secondaryButton} onClick={copy} type="button">
        <span className="material-symbols-outlined" aria-hidden="true">call</span> Copy contact number
      </button>
      <span className={styles.srOnly} aria-live="polite">{message}</span>
    </div>
  );
}

