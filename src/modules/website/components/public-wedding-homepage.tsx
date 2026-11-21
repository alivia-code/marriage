import Image from "next/image";
import {
  AddToCalendarLink,
  CopyConciergeButton,
  GalleryGrid,
  InvitationTrigger,
  SiteHeader,
  WeddingSiteShell,
} from "./wedding-site-interactions";
import { getWeddingMonogram } from "../wedding-monogram";
import styles from "../styles/public-wedding-homepage.module.css";
import type { WebsiteContent, WebsiteTemplateId } from "../website-content";
import { GuestRsvpForm } from "@/modules/invitations/components/guest-rsvp-form";
import { GuestMusicWidget } from "@/modules/invitations/components/guest-music-widget";

const sectionIds = ["hero", "story", "itinerary", "sangeet", "venue", "gallery", "rsvp"] as const;

type GuestInvitationView = { token: string; guests: { id: string; fullName: string }[]; events: { id: string; title: string; dateLabel: string; venue: string }[] };

export function PublicWeddingHomepage({ wedding, templateId = "EDITORIAL_ROMANCE", invitation, storyPhotoUrl = (src) => src }: { wedding: WebsiteContent; templateId?: WebsiteTemplateId; invitation?: GuestInvitationView; storyPhotoUrl?: (src: string) => string }) {
  const [coupleImage, sangeetImage, stationeryImage] = wedding.gallery;
  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([wedding.venueAddress, wedding.venue, wedding.location].filter(Boolean).join(", "))}`;
  const initialTheme = ({ EDITORIAL_ROMANCE: "editorial-romance", MODERN_CLASSIC: "modern-classic", INDIAN_CONTEMPORARY: "indian-contemporary", INTIMATE_CELEBRATION: "intimate-celebration" } as const)[templateId];

  return (
    <WeddingSiteShell content={wedding} initialTheme={initialTheme}>
      <SiteHeader content={wedding} />
      <a className={styles.skipLink} href="#main-content">Skip to content</a>
      <main id="main-content" tabIndex={-1}>
        <section className={styles.hero} id={sectionIds[0]} aria-labelledby="hero-title">
          <div className={styles.heroInner}>
            <div className={styles.heroCopy}>
              <p className={styles.eyebrow}>{wedding.location} {wedding.dateLabel && <>· {wedding.dateLabel}</>}</p>
              <p className={styles.scriptHero}>{wedding.heroLine}</p>
              <h1 id="hero-title">{wedding.couple}</h1>
              <p className={styles.heroLocation}>{wedding.venue}{wedding.venue && wedding.location && <span aria-hidden="true"> · </span>}{wedding.location}</p>
              {wedding.invitation.copy && <p className={styles.heroDescription}>{wedding.invitation.copy}</p>}
              <div className={styles.heroActions}>
                <a className={styles.primaryButton} href="#itinerary">
                  Ceremonial Itinerary <span className="material-symbols-outlined" aria-hidden="true">arrow_downward</span>
                </a>
                <InvitationTrigger className={styles.secondaryButton}>
                  <span className="material-symbols-outlined" aria-hidden="true">mail</span> Unseal Invitation
                </InvitationTrigger>
              </div>
            </div>
            <div className={styles.heroArtwork} aria-label="Wedding keepsakes and celebration photographs">
              {coupleImage && <figure className={`${styles.heroPhoto} ${styles.heroPhotoMain}`}>
                <Image alt={coupleImage.alt} fill priority sizes="(max-width: 760px) 90vw, 48vw" src={coupleImage.src} />
                {(coupleImage.title || coupleImage.caption) && <figcaption>{coupleImage.title && <span>{coupleImage.title}</span>}{coupleImage.caption && <small>{coupleImage.caption}</small>}</figcaption>}
              </figure>}
              {sangeetImage && <figure className={`${styles.heroPhoto} ${styles.heroPhotoSide}`}>
                <Image alt={sangeetImage.alt} fill sizes="(max-width: 760px) 42vw, 20vw" src={sangeetImage.src} />
                {(sangeetImage.title || sangeetImage.caption) && <figcaption>{sangeetImage.title && <span>{sangeetImage.title}</span>}{sangeetImage.caption && <small>{sangeetImage.caption}</small>}</figcaption>}
              </figure>}
              {stationeryImage && <figure className={`${styles.heroPhoto} ${styles.heroPhotoSmall}`}>
                <Image alt={stationeryImage.alt} fill sizes="(max-width: 760px) 38vw, 18vw" src={stationeryImage.src} />
                {(stationeryImage.title || stationeryImage.caption) && <figcaption>{stationeryImage.title && <span>{stationeryImage.title}</span>}{stationeryImage.caption && <small>{stationeryImage.caption}</small>}</figcaption>}
              </figure>}
            </div>
          </div>
          <a className={styles.scrollCue} href="#story"><span className="material-symbols-outlined" aria-hidden="true">south</span><span>Our story</span></a>
        </section>

        <section className={`${styles.section} ${styles.storySection}`} id={sectionIds[1]} aria-labelledby="story-title">
          <div className={styles.sectionHeading}>
            <p className={styles.eyebrow}>Chapter · One to Forever</p>
            <h2 id="story-title">Our Journey</h2>
            <span className={styles.headingFlourish} aria-hidden="true">✦</span>
          </div>
          <div className={styles.storyTimeline}>
            {wedding.story.map((chapter, index) => (
              <article className={styles.storyCard} key={chapter.title}>
                <div className={styles.storyMarker} aria-hidden="true"><span>0{index + 1}</span></div>
                <div className={styles.storyMeta}><span>{chapter.date}</span><span>{chapter.place}</span></div>
                <h3>{chapter.title}</h3>
                {wedding.gallery.filter((photo) => photo.src === chapter.photoSrc).slice(0, 1).map((photo) => (
                  <Image key={photo.src} className={styles.storyPhoto} src={storyPhotoUrl(photo.src)} alt={photo.alt} width={720} height={480} unoptimized />
                ))}
                <p>{chapter.copy}</p>
                <span className={styles.storyNote}>{chapter.note}</span>
              </article>
            ))}
          </div>
          {!wedding.story.length && <p className={styles.unavailableNote}>The couple’s story will be shared here soon.</p>}
          <p className={styles.storyEnd}>Our sacred union <span aria-hidden="true">✧</span></p>
        </section>

        <section className={`${styles.section} ${styles.itinerarySection}`} id={sectionIds[2]} aria-labelledby="itinerary-title">
          <div className={styles.sectionHeading}>
            <p className={styles.eyebrow}><span className="material-symbols-outlined" aria-hidden="true">auto_awesome</span> Sacred Mewar Ceremonial Chronicle</p>
            <h2 id="itinerary-title">Ceremonial Itinerary</h2>
            <p className={styles.sectionIntro}>A celebration of meaningful traditions, joyful gatherings, and lasting memories</p>
          </div>
          <div className={styles.eventList}>
            {wedding.events.map((event, index) => (
              <article className={styles.eventCard} id={`event-${event.id}`} key={event.id}>
                <div className={styles.eventDate}>
                  <span className={styles.eventDay}>{event.date.slice(-2)}</span>
                  <span>{new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" }).format(new Date(`${event.date}T12:00:00Z`))}</span>
                </div>
                <div className={styles.eventContent}>
                  <div className={styles.eventKicker}><span>{event.ceremony}</span><span>{event.startTime} IST</span></div>
                  <h3>{event.title}</h3>
                  <p className={styles.eventPlace}><span className="material-symbols-outlined" aria-hidden="true">location_on</span>{event.venue}</p>
                  <p className={styles.eventDescription}>{event.description}</p>
                  <p className={styles.attire}><span>Attire</span> {event.attire} <i aria-hidden="true">·</i> {event.note}</p>
                  <div className={styles.eventActions}>
                    <a className={styles.eventPrimaryButton} href="#rsvp">View Details &amp; RSVP <span className="material-symbols-outlined" aria-hidden="true">arrow_forward</span></a>
                    <AddToCalendarLink event={event} couple={wedding.couple} />
                  </div>
                </div>
                <span className={styles.eventOrdinal} aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
              </article>
            ))}
          </div>
          {!wedding.events.length && <p className={styles.unavailableNote}>Event details will be added here when they are ready to share.</p>}
        </section>

        <section className={`${styles.section} ${styles.sangeetSection}`} id={sectionIds[3]} aria-labelledby="sangeet-title">
          <div className={styles.sangeetIntro}>
            <p className={styles.eyebrow}>Music &amp; Celebration</p>
            <h2 id="sangeet-title">Sangeet Music</h2>
            {sangeetImage && <div className={styles.musicArtwork}>
              <Image alt={sangeetImage.alt} fill sizes="(max-width: 760px) 90vw, 42vw" src={sangeetImage.src} />
              <span className={styles.musicArtworkCaption}>{sangeetImage.title}</span>
            </div>}
          </div>
          <div className={styles.songPanel}>
            {wedding.songs.length > 0 && <section className={styles.couplePlaylist} aria-labelledby="couple-playlist-title">
              <h3 id="couple-playlist-title">The Couple’s Playlist</h3>
              <ol>
                {wedding.songs.map((song, index) => (
                  <li key={`${song.title}-${index}`}>
                    <strong>{song.title}</strong>
                    {song.film && <span>{song.film}</span>}
                  </li>
                ))}
              </ol>
            </section>}
            <GuestMusicWidget token={invitation?.token} guests={invitation?.guests ?? []} />
          </div>
        </section>

        <section className={`${styles.section} ${styles.venueSection}`} id={sectionIds[4]} aria-labelledby="venue-title">
          <div className={styles.venueImage}>
            {coupleImage && <Image alt={coupleImage.alt} fill sizes="(max-width: 760px) 100vw, 50vw" src={coupleImage.src} />}
              <span className={styles.venueImageLabel}>Destination {wedding.location}</span>
          </div>
          <div className={styles.venueContent}>
            <p className={styles.eyebrow}>Wedding celebrations</p>
            <h2 id="venue-title">{wedding.venue || "The Wedding Venue"}</h2>
            <div className={styles.venueFeature}>
              <span className={styles.venueFeatureIcon} aria-hidden="true">✧</span>
              <div><h3>{wedding.venue}</h3><p className={styles.venueSubhead}>{wedding.location}</p><p>{wedding.venueStory}</p></div>
            </div>
            <div className={styles.venueFacts}>
              {wedding.venueDetails.map((detail) => (
                <article className={styles.venueFact} key={detail.title}>
                  <span className="material-symbols-outlined" aria-hidden="true">{detail.icon}</span>
                  <div><h3>{detail.title}</h3><p>{detail.text}</p></div>
                </article>
              ))}
            </div>
            <div className={styles.venueActions}>
              {(wedding.venueAddress || wedding.venue || wedding.location) && <a className={styles.secondaryButton} href={mapUrl} rel="noreferrer" target="_blank">
                <span className="material-symbols-outlined" aria-hidden="true">near_me</span> Directions <span className={styles.srOnly}>(opens in a new tab)</span>
              </a>}
              {wedding.conciergePhone && <>
                <a className={styles.conciergePhone} href={`tel:${wedding.conciergePhone.replace(/[^+\d]/g, "")}`}>{wedding.conciergePhone}</a>
                <CopyConciergeButton phone={wedding.conciergePhone} />
              </>}
            </div>
            {wedding.venueAddress && <p className={styles.venueAddress}>{wedding.venueAddress}</p>}
          </div>
        </section>

        <section className={`${styles.section} ${styles.gallerySection}`} id={sectionIds[5]} aria-labelledby="gallery-title">
          <div className={styles.galleryHeading}>
            <div>
              <p className={styles.eyebrow}>Visual Keepsakes</p>
              <h2 id="gallery-title">Fine Art Gallery</h2>
              <p>Moments shared by the couple and their guests</p>
            </div>
            <div className={styles.galleryActions}>
              <p>Photos selected by the couple</p>
            </div>
          </div>
          {!wedding.gallery.length && <p className={styles.unavailableNote}>The couple’s selected photos will appear here.</p>}
          <GalleryGrid images={wedding.gallery} />
        </section>

        <section className={`${styles.section} ${styles.rsvpSection}`} id={sectionIds[6]} aria-labelledby="rsvp-title">
          <div className={styles.rsvpAside}>
            <p className={styles.eyebrow}>Padharo Mhare Desh</p>
            <h2>With Love<br /><em>&amp; Anticipation</em></h2>
            <p>We would be honoured by your presence as we begin our forever together.</p>
            <div className={styles.rsvpSeal} aria-hidden="true">{getWeddingMonogram(wedding)}</div>
            {wedding.rsvpDeadline && <p className={styles.rsvpDeadline}>Kindly confirm your presence by<br /><strong>{wedding.rsvpDeadline}</strong></p>}
          </div>
          <div className={styles.rsvpFormWrap}>
            <p className={styles.eyebrow}>Attendance Confirmation</p>
            <h2 id="rsvp-title">Confirm Your Presence</h2>
            {invitation
              ? <GuestRsvpForm token={invitation.token} guests={invitation.guests} events={invitation.events} />
              : <p className={styles.rsvpIntro}>RSVP is available through your personal invitation link, which shows only the guests and ceremonies assigned to you.</p>}
          </div>
        </section>
      </main>
      <footer className={styles.footer}>
        <a className={styles.footerBrand} href="#hero">{wedding.couple}</a>
        <p>With love &amp; anticipation · {wedding.location}</p>
        <a href="#hero">Return to the beginning <span aria-hidden="true">↑</span></a>
      </footer>
    </WeddingSiteShell>
  );
}

