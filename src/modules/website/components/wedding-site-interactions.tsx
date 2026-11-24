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

function InvitationCard({ content, onEnter, isCover = false }: { content: WebsiteContent; onEnter: () => void; isCover?: boolean }) {
  const [unsealed, setUnsealed] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const Heading = isCover ? "h1" : "h2";

  return (
    <div className={styles.invitationCard} data-unsealed={unsealed}>
      {unsealed ? (
        <>
          <p className={styles.eyebrow}>You’re invited</p>
          {content.invitation.hostLine && <p className={styles.invitationHost}>{content.invitation.hostLine}</p>}
          <Heading id="invitation-title" ref={titleRef} tabIndex={-1}>{content.invitation.title || content.couple}</Heading>
          {(content.invitation.location || content.venue || content.location) && <p className={styles.invitationLocation}>{content.invitation.location || [content.venue, content.location].filter(Boolean).join(" · ")}</p>}
          {content.dateLabel && <p className={styles.invitationDate}>{content.dateLabel}</p>}
          {content.invitation.copy && <p className={styles.invitationMessage}>{content.invitation.copy}</p>}
          <button className={styles.primaryButton} onClick={onEnter} type="button">Enter wedding website</button>
        </>
      ) : (
        <>
          <p className={styles.eyebrow}>The Wedding Invitation</p>
          <Heading id="invitation-title" ref={titleRef} tabIndex={-1}>{content.couple}</Heading>
          {content.dateLabel && <p className={styles.invitationDate}>{content.dateLabel}</p>}
          <button className={styles.unsealButton} onClick={() => {
            setUnsealed(true);
            requestAnimationFrame(() => titleRef.current?.focus());
          }} type="button">
            <span className={styles.waxSeal} aria-hidden="true">{getWeddingMonogram(content)}</span>
            <span>Unseal Invitation</span>
          </button>
          {content.location && <p className={styles.invitationLocation}>{content.location}</p>}
        </>
      )}
    </div>
  );
}

export function WeddingSiteShell({ children, content, initialTheme = "editorial-romance", preview }: { children: ReactNode; content: WebsiteContent; initialTheme?: Theme; preview?: boolean }) {
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [entered, setEntered] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [invitationOpen, setInvitationOpen] = useState(false);

  const openInvitation = useCallback(() => setInvitationOpen(true), []);
  const closeInvitation = () => dialogRef.current?.close();

  useEffect(() => {
    if (!invitationOpen) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.showModal();
    return () => {
      document.body.style.overflow = previousOverflow;
      if (dialog.open) dialog.close();
    };
  }, [invitationOpen]);

  useEffect(() => {
    if (!entered) return;
    const hash = window.location.hash.slice(1);
    let sectionId = hash;
    try { sectionId = decodeURIComponent(hash); } catch { /* Ignore malformed fragments. */ }
    const target = document.getElementById(sectionId) ?? document.getElementById("hero");
    target?.focus({ preventScroll: true });
    if (sectionId && target?.id === sectionId) target.scrollIntoView({ block: "start" });
    else window.scrollTo(0, 0);
  }, [entered]);

  return (
    <WeddingControlsContext.Provider value={{ openInvitation }}>
      <div className={styles.site} data-theme={theme} data-wedding-site>
        {entered ? (
          <>
            {children}
            <div id="wedding-themes" className={styles.themeSwitcher} aria-label="Wedding themes" tabIndex={-1}>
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
            {invitationOpen && (
              <dialog aria-labelledby="invitation-title" className={styles.invitationDialog} onClose={() => setInvitationOpen(false)} ref={dialogRef}>
                <InvitationCard content={content} onEnter={closeInvitation} />
                <button aria-label="Close invitation" className={styles.modalClose} onClick={closeInvitation} type="button">
                  <span className="material-symbols-outlined" aria-hidden="true">close</span>
                </button>
              </dialog>
            )}
          </>
        ) : (
          <main aria-labelledby="invitation-title" className={styles.invitationCover}>
            <InvitationCard content={content} isCover onEnter={() => setEntered(true)} />
          </main>
        )}
        {preview && <p className={styles.previewNotice}>Private draft preview</p>}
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
  const menuButton = useRef<HTMLButtonElement>(null);
  const drawerClose = useRef<HTMLButtonElement>(null);
  const closeMenu = useCallback(() => {
    setMenuOpen(false);
    menuButton.current?.focus();
  }, []);
  useEffect(() => {
    if (!menuOpen) return;
    drawerClose.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeMenu();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [closeMenu, menuOpen]);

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
              ref={menuButton}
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
          <button aria-label="Close navigation menu" className={styles.drawerClose} onClick={closeMenu} ref={drawerClose} type="button">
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
            <a href={link.href} onClick={() => {
              setMenuOpen(false);
              document.getElementById(link.href.slice(1))?.focus({ preventScroll: true });
            }} key={link.href}>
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
  return value.replaceAll("\\", "\\\\").replaceAll(";", "\\;").replaceAll(",", "\\,").replace(/\r\n?|\n/g, "\\n");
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
    ...(event.endTime ? [`DTEND;TZID=Asia/Kolkata:${toIcsDate(event.date, event.endTime)}`] : []),
    `SUMMARY:${escapeIcsText(event.title)}`,
    `LOCATION:${escapeIcsText([event.venue, event.address].filter(Boolean).join(", "))}`,
    `DESCRIPTION:${escapeIcsText([event.description, event.attire && `Dress code: ${event.attire}`, event.note, event.mapsUrl].filter(Boolean).join("\n"))}`,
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

