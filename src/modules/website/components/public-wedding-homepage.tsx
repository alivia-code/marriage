import Image from "next/image";
import {
  AddToCalendarLink,
  CopyConciergeButton,
  InvitationTrigger,
  SiteHeader,
  WeddingSiteShell,
} from "./wedding-site-interactions";
import { EventDetails, formatEventTimes } from "./event-details";
import { MehendiMotif, ReceptionMotif, SangeetMotif, SeedMotif, ToranGarland, Turntable, WeddingMotif } from "./storybook-illustrations";
import styles from "../styles/public-wedding-homepage.module.css";
import book from "../styles/storybook.module.css";
import type { WebsiteContent, WebsiteTemplateId, WeddingEvent } from "../website-content";
import { GuestRsvpForm } from "@/modules/invitations/components/guest-rsvp-form";
import { GuestMusicWidget } from "@/modules/invitations/components/guest-music-widget";
import { photoUrl, type WeddingPersonalization } from "../personalization";

type GuestInvitationView = { token: string; guests: { id: string; fullName: string; allowedHeadcount: number }[]; events: WeddingEvent[] };

const themes = {
  EDITORIAL_ROMANCE: "editorial-romance",
  MODERN_CLASSIC: "modern-classic",
  INDIAN_CONTEMPORARY: "indian-contemporary",
  INTIMATE_CELEBRATION: "intimate-celebration",
} as const;

const dateFormat = new Intl.DateTimeFormat("en-IN", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

function ceremonyIllustration(event: WeddingEvent) {
  const label = `${event.ceremony} ${event.title}`;
  if (/meh[en]ndi|haldi|henna|chooda/i.test(label)) return MehendiMotif;
  if (/sangeet|music|dance/i.test(label)) return SangeetMotif;
  if (/reception|cocktail/i.test(label)) return ReceptionMotif;
  return WeddingMotif;
}

function CoupleCard({ name, role, photo, occupation, message }: { name: string; role: string; photo?: string; occupation?: string; message?: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => [...part][0]).join("");
  return <article className={book.coupleCard}>
    <div className={book.portrait} aria-hidden="true">
      {photo ? <div className={book.portraitPhoto}><Image alt="" src={photoUrl(photo)} fill unoptimized /></div>
        : <div><SeedMotif /><span>{initials}</span><SeedMotif /></div>}
    </div>
    <div className={book.profileIdentity}>
      <p className={book.pill}>{role}</p>
      <h3>{name}</h3>
      {occupation && <p className={book.occupation}>{occupation}</p>}
    </div>
    {message && <blockquote className={book.profileMessage}>{message}</blockquote>}
  </article>;
}

export function PublicWeddingHomepage({ wedding, templateId = "EDITORIAL_ROMANCE", invitation, preview, personalization }: {
  wedding: WebsiteContent;
  templateId?: WebsiteTemplateId;
  invitation?: GuestInvitationView;
  preview?: boolean;
  personalization?: WeddingPersonalization;
}) {
  const [heroArtwork, musicArtwork, stationeryArtwork] = wedding.artwork;
  const details = personalization?.fields;
  const photos = personalization?.photos;
  const hasLoveStory = Boolean(details?.storyTitle || details?.storyDescription);
  const calendarGeneratedAt = new Date().toISOString();
  const venueLabel = [...new Set([wedding.venue, wedding.location].filter(Boolean))].join(" · ");
  const mapQuery = [wedding.venueAddress, wedding.venue, wedding.location].filter(Boolean).join(", ");
  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`;

  return (
    <WeddingSiteShell content={wedding} initialTheme={themes[templateId]} preview={preview}>
      <a className={styles.skipLink} href="#main-content">Skip to content</a>
      <SiteHeader content={wedding} preview={preview} />
      <main className={book.main} id="main-content" tabIndex={-1}>
        <section className={book.hero} id="hero" aria-labelledby="hero-title" tabIndex={-1}>
          <div className={book.heroInner}>
            <p className={book.ornamentLabel}><SeedMotif /> Celebrating the Wedding of <SeedMotif /></p>
            <h1 id="hero-title">{wedding.couple.split(/(\s&\s)/).map((part, index) => part === " & " ? <em key={index}> &amp; </em> : part)}</h1>
            {(wedding.dateLabel || venueLabel) && <div className={book.heroMeta}>
              {wedding.dateLabel && <span><span className="material-symbols-outlined" aria-hidden="true">calendar_today</span>{wedding.dateLabel}</span>}
              {venueLabel && <span>{venueLabel}</span>}
            </div>}
            <div className={book.heroFlourish} aria-hidden="true"><SeedMotif /></div>
            {wedding.invitation.copy && <p className={book.heroCopy}>{wedding.invitation.copy}</p>}
            <figure className={book.heroFigure}>
              <div className={book.frame}>
                <div className={book.heroImage} data-uploaded={Boolean(photos?.couple)}>
                  <Image alt={photos?.couple ? `Wedding portrait of ${wedding.couple}` : heroArtwork?.alt ?? ""} fill priority={!photos?.couple} sizes="(max-width: 56rem) 94vw, 56rem" src={photos?.couple ? photoUrl(photos.couple) : heroArtwork?.src ?? "/wedding-storybook/mandap.jpg"} unoptimized={Boolean(photos?.couple || heroArtwork)} />
                </div>
              </div>
              {((!photos?.couple && heroArtwork?.title) || wedding.heroLine) && <figcaption>
                {[...new Set([!photos?.couple && heroArtwork?.title, wedding.heroLine].filter(Boolean))].join(" · ")}
              </figcaption>}
            </figure>
            <div className={book.actions}>
              <a className={styles.secondaryButton} href="#itinerary">Explore Celebrations <span className="material-symbols-outlined" aria-hidden="true">south</span></a>
              <InvitationTrigger className={styles.primaryButton}><span className="material-symbols-outlined" aria-hidden="true">mail</span> View Invitation</InvitationTrigger>
            </div>
          </div>
        </section>

        <section className={book.tinted} id="story" aria-labelledby="story-title" tabIndex={-1}>
          <div className={book.wide}>
            <div className={book.sectionHeading}>
              <p className={book.ornamentLabel}><SeedMotif /> Our Story <SeedMotif /></p>
              <h2 id="story-title">How We Fell in Love</h2>
            </div>
            {hasLoveStory && <article className={`${book.chapter} ${book.loveStory}`}>
              <SeedMotif />
              <h3>{details?.storyTitle || "Our Love Story"}</h3>
              {details?.storyDescription && <p className={book.personalMessage}>{details.storyDescription}</p>}
            </article>}
            {wedding.story.length ? <div className={book.chapters}>
              {wedding.story.map((chapter, index) => {
                const artwork = wedding.artwork.find((photo) => photo.src === chapter.photoSrc);
                return <article className={book.chapter} key={index}>
                  {(chapter.date || chapter.place) && <p className={book.pill}>{[chapter.date, chapter.place].filter(Boolean).join(" · ")}</p>}
                  {artwork && <div className={book.chapterImage}>
                    <Image alt={artwork.alt} fill sizes="(max-width: 42rem) 90vw, (max-width: 60rem) 45vw, 22rem" src={artwork.src} unoptimized />
                  </div>}
                  <h3>{chapter.title}</h3>
                  <p>{chapter.copy}</p>
                  {chapter.note && <p className={book.chapterNote}>{chapter.note}</p>}
                </article>;
              })}
            </div> : !hasLoveStory && <p className={book.empty}>The couple’s story will be shared here soon.</p>}
          </div>
        </section>

        <section className={book.section} id="the-couple" aria-labelledby="couple-title" tabIndex={-1}>
          <div className={book.wrap}>
            <div className={book.sectionHeading}>
              <p className={book.ornamentLabel}><SeedMotif /> Kindred Spirits <SeedMotif /></p>
              <h2 id="couple-title">Meet the Couple</h2>
            </div>
            <div className={book.coupleCards}>
              <CoupleCard name={wedding.groom} role="The Groom" photo={photos?.groom} occupation={details?.groomOccupation} message={details?.groomMessage} />
              <CoupleCard name={wedding.bride} role="The Bride" photo={photos?.bride} occupation={details?.brideOccupation} message={details?.brideMessage} />
            </div>
          </div>
        </section>

        <section className={book.tinted} id="itinerary" aria-labelledby="itinerary-title" tabIndex={-1}>
          <div className={book.wrap}>
            <div className={book.sectionHeading}>
              <p className={book.ornamentLabel}>Ceremonial Itinerary</p>
              <h2 id="itinerary-title">The Wedding Celebrations</h2>
            </div>
            {wedding.events.length ? <div className={book.events}>
              {wedding.events.map((event) => {
                const Illustration = ceremonyIllustration(event);
                return <article className={book.event} id={`event-${event.id}`} key={event.id} tabIndex={-1}>
                  <div className={book.eventHeader}>
                    <time dateTime={event.date}>{dateFormat.format(new Date(`${event.date}T12:00:00Z`))}</time>
                    {event.ceremony && <p className={book.ornamentLabel}>{event.ceremony}</p>}
                  </div>
                  <div className={book.eventContent}>
                    <div className={book.eventIdentity}><span className={book.eventMotif}><Illustration /></span><h3>{event.title}</h3></div>
                    <p className={book.eventTime}><span className="material-symbols-outlined" aria-hidden="true">schedule</span>{formatEventTimes(event)} IST</p>
                    <EventDetails event={event} />
                    {event.description && <p>{event.description}</p>}
                    <div className={book.actions}>
                      {event.youtubeLivestreamUrl && <a className={styles.eventSecondaryButton} href={event.youtubeLivestreamUrl} target="_blank" rel="noopener noreferrer">
                        <span className="material-symbols-outlined" aria-hidden="true">play_circle</span> Watch Live
                        <span className={styles.srOnly}> for {event.title} on YouTube (opens in a new tab)</span>
                      </a>}
                      {invitation?.events.some((assigned) => assigned.id === event.id) && <a className={styles.eventPrimaryButton} href="#rsvp">RSVP <span className="material-symbols-outlined" aria-hidden="true">arrow_forward</span></a>}
                      <AddToCalendarLink event={event} couple={wedding.couple} generatedAt={calendarGeneratedAt} />
                    </div>
                  </div>
                </article>;
              })}
            </div> : <p className={book.empty}>{preview || invitation ? "Event details will be added here when they are ready to share." : "Open your personal invitation to see your celebration schedule."}</p>}
          </div>
        </section>

        <section className={book.tinted} id="sangeet" aria-labelledby="sangeet-title" tabIndex={-1}>
          <div className={`${book.wrap} ${book.music}`}>
            <div>
              <figure className={book.turntable}>
                <Turntable />
                <figcaption>33 ⅓ RPM · Soundtrack of Forever</figcaption>
              </figure>
              {musicArtwork && <figure className={book.extraArtwork}>
                <Image alt={musicArtwork.alt} width={540} height={360} src={musicArtwork.src} unoptimized />
                {musicArtwork.title && <figcaption>{musicArtwork.title}</figcaption>}
              </figure>}
            </div>
            <div>
              <p className={book.ornamentLabel}>Harmonies of Love</p>
              <h2 id="sangeet-title">Songs for the Sangeet &amp; Starlight</h2>
              {wedding.songs.length > 0 && <section className={book.playlist} aria-labelledby="couple-playlist-title">
                <h3 id="couple-playlist-title">The Couple’s Playlist</h3>
                <ol>
                  {wedding.songs.map((song, index) => (
                    <li key={index}>
                      <span className={book.trackNumber} aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                      <div><strong>{song.title}</strong>{song.film && <span>{song.film}</span>}</div>
                    </li>
                  ))}
                </ol>
              </section>}
              <GuestMusicWidget token={invitation?.token} guests={invitation?.guests ?? []} />
            </div>
          </div>
        </section>

        <section className={book.section} id="venue" aria-labelledby="venue-title" tabIndex={-1}>
          <div className={book.wrap}>
            <div className={book.sectionHeading}>
              <p className={book.ornamentLabel}>Wedding Destination</p>
              <h2 id="venue-title">{wedding.venue || "The Wedding Venue"}</h2>
            </div>
            <div className={book.venue}>
              {wedding.location && <p>{wedding.location}</p>}
              {wedding.venueAddress && wedding.venueAddress !== wedding.location && <p>{wedding.venueAddress}</p>}
              {wedding.venueStory && <p>{wedding.venueStory}</p>}
              {wedding.venueDetails.length > 0 && <div className={styles.venueFacts}>
                {wedding.venueDetails.map((detail) => (
                  <article className={styles.venueFact} key={detail.title}>
                    <span className="material-symbols-outlined" aria-hidden="true">{detail.icon}</span>
                    <div><h3>{detail.title}</h3><p>{detail.text}</p></div>
                  </article>
                ))}
              </div>}
              <div className={book.actions}>
                {mapQuery && <a className={styles.secondaryButton} href={mapUrl} rel="noreferrer" target="_blank">
                  <span className="material-symbols-outlined" aria-hidden="true">near_me</span> Directions <span className={styles.srOnly}>(opens in a new tab)</span>
                </a>}
                {wedding.conciergePhone && <>
                  <a className={styles.conciergePhone} href={`tel:${wedding.conciergePhone.replace(/[^+\d]/g, "")}`}>{wedding.conciergePhone}</a>
                  <CopyConciergeButton phone={wedding.conciergePhone} />
                </>}
              </div>
            </div>
          </div>
        </section>

        <section className={book.tinted} id="rsvp" aria-labelledby="rsvp-title" tabIndex={-1}>
          <div className={`${book.wrap} ${book.closing}`}>
            <ToranGarland />
            <div className={book.sectionHeading}>
              <p className={book.ornamentLabel}>With Joyful Anticipation</p>
              <h2 id="rsvp-title">{invitation ? "Confirm Your Presence" : "We can’t wait to celebrate with you"}</h2>
            </div>
            {wedding.rsvpDeadline && <p>Please respond by <strong>{wedding.rsvpDeadline}</strong>.</p>}
            {invitation
              ? <div className={book.rsvp}><GuestRsvpForm token={invitation.token} guests={invitation.guests} events={invitation.events} /></div>
              : <p>To RSVP, open the personal invitation link shared with you.</p>}
            {stationeryArtwork && <figure className={book.extraArtwork}>
              <Image alt={stationeryArtwork.alt} width={540} height={360} src={stationeryArtwork.src} unoptimized />
              {stationeryArtwork.title && <figcaption>{stationeryArtwork.title}</figcaption>}
            </figure>}
            <p className={book.signature}>{wedding.couple}</p>
          </div>
        </section>
      </main>
      <footer className={styles.footer}>
        <a className={styles.footerBrand} href="#hero">{wedding.couple}</a>
        {wedding.location && <p>{wedding.location}</p>}
        <a href="#hero">Back to top <span aria-hidden="true">↑</span></a>
      </footer>
    </WeddingSiteShell>
  );
}
