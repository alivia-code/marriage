import Image from "next/image";
import Link from "next/link";
import { googleSignInEnabled } from "@/config/env";
import { WorkspacePreview } from "@/modules/marketing/components/workspace-preview";
import styles from "@/modules/marketing/styles/public-landing-page.module.css";
import { redirectAuthenticatedUser } from "@/server/auth/redirect-authenticated-user";

export const metadata = {
  title: "Make My Marriage | Your wedding, beautifully brought together",
  description: "Create a beautiful wedding website, manage guests, collect RSVPs, and bring every celebration detail together.",
};

export const dynamic = "force-dynamic";

const features = [
  { icon: "calendar_month", title: "Events & calendar", text: "Keep every ceremony, time, and venue in one schedule." },
  { icon: "groups", title: "Guests & families", text: "Group households and choose which events each guest can attend." },
  { icon: "mail", title: "Invitations & RSVPs", text: "Send private invitations and see how many people are coming to each celebration." },
  { icon: "web", title: "Your wedding website", text: "Share your story, schedule, and venue details when you’re ready to publish." },
  { icon: "group_add", title: "Plan together", text: "Invite a partner or planner with Admin or Manager access." },
  { icon: "music_note", title: "Wedding playlist", text: "Collect song suggestions and share your celebration playlist." },
];

const steps = [
  { title: "Create your space", text: "Add your names, wedding date, and location." },
  { title: "Make it yours", text: "Build your schedule, group your guests, and edit your wedding website." },
  { title: "Share with your guests", text: "Publish when you’re ready, send invitations, and track responses." },
];

export default async function HomePage() {
  await redirectAuthenticatedUser();

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link className={styles.brand} href="/" aria-label="Make My Marriage home">
          <span className={styles.brandMark} aria-hidden="true">M</span>
          <span>Make My Marriage</span>
        </Link>
        <nav className={styles.nav} aria-label="Main navigation">
          <a href="#features">Features</a>
          <a href="#how-it-works">How it works</a>
          <a href="#workspace">Workspace</a>
        </nav>
        <div className={styles.headerActions}>
          <Link className={styles.textLink} href="/login">Sign in</Link>
          <Link className={styles.smallButton} href="/register">Sign up</Link>
        </div>
      </header>

      <section className={styles.hero} aria-labelledby="hero-title">
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>The wedding workspace</p>
          <h1 id="hero-title">Every love story deserves a <em>beautiful beginning.</em></h1>
          <p className={styles.heroText}>A shared space for your ceremonies, guest list, and all the little details that make the celebration yours.</p>
          <div className={styles.heroActions}>
            <Link className={styles.primaryButton} href="/register">Begin your journey <span aria-hidden="true">→</span></Link>
            <a className={styles.secondaryButton} href="#how-it-works">See how it works</a>
          </div>
          <a className={styles.heroPreviewLink} href="#workspace">Explore the demo workspace <span aria-hidden="true">↓</span></a>
        </div>
        <figure className={styles.heroCard}>
          <div className={styles.heroPhoto}>
            <Image src="/wedding-setup/couple.jpg" alt="A couple beneath a flower-covered pavilion beside a lake in Udaipur" fill priority sizes="(max-width: 800px) 92vw, 42vw" />
          </div>
          <figcaption className={styles.heroCaption}>
            <div><span className={styles.eyebrow}>Demo wedding</span><strong>Aarav &amp; Riya</strong></div>
            <div className={styles.heroLocation}><span>14 February 2027</span><span>Jagmandir Island · Udaipur</span></div>
          </figcaption>
        </figure>
      </section>

      <WorkspacePreview />

      <section className={styles.featuresSection} id="features" aria-labelledby="features-title">
        <div className={styles.sectionHeading}>
          <h2 id="features-title">Your wedding plans in one place</h2>
          <p>From the first ceremony to the last guest response.</p>
        </div>
        <div className={styles.featureGrid}>
          {features.map(({ icon, title, text }) => (
            <article className={styles.featureCard} key={title}>
              <span className="material-symbols-outlined" aria-hidden="true">{icon}</span>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className={styles.stepsSection} id="how-it-works" aria-labelledby="steps-title">
        <div className={styles.sectionHeading}><h2 id="steps-title">How it works</h2></div>
        <ol className={styles.stepsGrid}>
          {steps.map(({ title, text }) => <li className={styles.step} key={title}><h3>{title}</h3><p>{text}</p></li>)}
        </ol>
      </section>

      <section className={styles.previewSection} id="preview" aria-labelledby="preview-title">
        <div className={styles.previewImage}>
          <Image src="/wedding-setup/venue.jpg" alt="A lakeside wedding pavilion set for a celebration" fill sizes="(max-width: 800px) 92vw, 46vw" />
        </div>
        <div className={styles.previewCopy}>
          <h2 id="preview-title">A wedding website that feels like you</h2>
          <p>Give guests one place for your story, ceremony details, directions, and RSVP.</p>
          <Link className={styles.textLink} href="/register">Create your wedding website <span aria-hidden="true">→</span></Link>
        </div>
      </section>

      <section className={styles.entrySection} aria-labelledby="entry-title">
        <figure className={styles.entryEditorial}>
          <figcaption>Illustrative testimonial · fictional couple</figcaption>
          <blockquote>“We’d love to give our families one place to find the schedule and tell us which celebrations they can join.”</blockquote>
          <span>Demo couple, Aarav &amp; Riya</span>
        </figure>
        <div className={styles.entryActions}>
          <h2 id="entry-title">Your wedding workspace awaits</h2>
          <div className={styles.entryButtons}>
            <Link className={styles.primaryButton} href="/login">Sign in</Link>
            <Link className={styles.secondaryButton} href="/register">Create an account</Link>
          </div>
          {googleSignInEnabled && <>
            <div className={styles.entryDivider}><span>or</span></div>
            <a className={styles.googleLink} href="/api/v1/auth/google/start">
              <span className={styles.googleMark} aria-hidden="true">G</span> Continue with Google
            </a>
          </>}
        </div>
      </section>

      <footer className={styles.footer}>
        <span>Make My Marriage</span>
        <div><a href="#features">Features</a><a href="#workspace">Workspace</a><Link href="/login">Sign in</Link></div>
      </footer>
    </main>
  );
}
