import Image from "next/image";
import Link from "next/link";
import { demoWedding } from "@/modules/website/data/demo-wedding";
import styles from "@/modules/marketing/styles/public-landing-page.module.css";
import { redirectAuthenticatedUser } from "@/server/auth/redirect-authenticated-user";

export const metadata = {
  title: "Make My Marriage | Your wedding, beautifully brought together",
  description: "Create a beautiful wedding website, manage guests, collect RSVPs, and bring every celebration detail together.",
};

export const dynamic = "force-dynamic";

const features = [
  { icon: "auto_awesome", title: "Bespoke wedding websites", text: "Shape a refined digital home for your story, ceremonies, venue, gallery, and joyful details." },
  { icon: "mail", title: "Thoughtful invitations", text: "Prepare private invitations for each guest or family, with the events that belong to them." },
  { icon: "event_available", title: "Effortless RSVPs", text: "Collect clear guest responses and see the celebration take shape from one calm dashboard." },
  { icon: "photo_library", title: "A private gallery", text: "Invite guests to share memories, review every upload, and publish only the moments you choose." },
  { icon: "music_note", title: "A soundtrack for the day", text: "Let guests suggest songs and build a playlist filled with the people you love." },
  { icon: "lock", title: "Made with care", text: "Private links, protected accounts, and wedding-scoped access keep your celebration personal." },
];

const steps = [
  { number: "01", title: "Create your space", text: "Start with your names, date, and the feeling you want your celebration to carry." },
  { number: "02", title: "Make it yours", text: "Edit your story, schedule, venue, invitations, gallery, and guest experience in one place." },
  { number: "03", title: "Share the joy", text: "Publish when you are ready, invite your people, and enjoy a smoother lead-up to the day." },
];

export default async function HomePage() {
  await redirectAuthenticatedUser();
  const featuredImage = demoWedding.gallery[0].src;

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link className={styles.brand} href="/" aria-label="Make My Marriage home"><span className={styles.brandMark}>M</span><span>Make My Marriage</span></Link>
        <nav className={styles.nav} aria-label="Main navigation"><a href="#features">The experience</a><a href="#how-it-works">How it works</a><a href="#preview">A glimpse</a></nav>
        <div className={styles.headerActions}><Link className={styles.textLink} href="/login">Sign in</Link><Link className={styles.smallButton} href="/register">Sign up</Link></div>
      </header>

      <section className={styles.hero} aria-labelledby="hero-title">
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}><span className="material-symbols-outlined" aria-hidden="true">sparkles</span> Your celebration, beautifully considered</p>
          <h1 id="hero-title">Every love story deserves a <em>beautiful beginning.</em></h1>
          <p className={styles.heroText}>Plan your celebration, bring your loved ones together, and create a wedding experience that feels unmistakably yours.</p>
          <div className={styles.heroActions}><Link className={styles.primaryButton} href="/register">Begin your journey <span aria-hidden="true">→</span></Link><a className={styles.secondaryButton} href="#features">Explore the experience</a></div>
          <p className={styles.heroNote}><span className="material-symbols-outlined" aria-hidden="true">verified</span> A calm, considered home for everything that matters.</p>
        </div>
        <div className={styles.heroVisual} aria-label="A preview of a Make My Marriage wedding workspace"><div className={styles.sunburst} aria-hidden="true" /><div className={styles.heroCard}><div className={styles.heroCardTop}><span>THE WEDDING EDIT</span><span>2027</span></div><div className={styles.heroCardContent}><p className={styles.script}>Your story, gathered beautifully</p><h2>Aarav <span>&amp;</span> Riya</h2><p>JAGMANDIR ISLAND · UDAIPUR</p><div className={styles.heroRule} /><span className="material-symbols-outlined" aria-hidden="true">favorite</span></div><div className={styles.heroCardBottom}><span>14 FEBRUARY 2027</span><span>MADE WITH LOVE</span></div></div><span className={`${styles.ornament} ${styles.ornamentOne}`} aria-hidden="true">✦</span><span className={`${styles.ornament} ${styles.ornamentTwo}`} aria-hidden="true">✧</span></div>
      </section>

      <section className={styles.entrySection} aria-labelledby="entry-title">
        <div className={styles.entryEditorial}><span className={styles.pill}>The Atelier Suite</span><h2 id="entry-title">Curated nuptials &amp; bespoke wedding websites</h2><p>Welcome to your digital wedding concierge. Craft your invitation, manage your guest experience, and keep every meaningful detail close at hand.</p><div className={styles.featuredCouple}><Image src={featuredImage} alt="A joyful wedding celebration" fill sizes="(max-width: 900px) 90vw, 32rem" /><div><span>Featured celebration</span><strong>Aarav &amp; Riya · Udaipur</strong></div></div><p className={styles.quote}>“Designed with the warmth of Indian hospitality and the finesse of high editorial print.”</p></div>
        <div className={styles.entryActions}><div className={styles.entryTabs}><span className={styles.activeTab}>Sign in</span><Link href="/register">Sign up</Link></div><p className={styles.eyebrow}>Your wedding workspace awaits</p><h2>Welcome to your next chapter</h2><p>Access your wedding concierge, guest responses, and celebration planning suite.</p><div className={styles.entryButtons}><Link className={styles.primaryButton} href="/login">Sign in to your dashboard <span aria-hidden="true">→</span></Link><Link className={styles.outlineButton} href="/register">Create an account</Link></div><div className={styles.entryDivider}><span>or begin with</span></div><Link className={styles.googleLink} href="/api/v1/auth/google/start"><span className={styles.googleMark}>G</span> Continue with Google</Link><p className={styles.entryFooter}>Already planning together? <Link href="/login">Sign in</Link> to continue.</p></div>
      </section>

      <section className={styles.featuresSection} id="features" aria-labelledby="features-title"><div className={styles.sectionHeading}><p className={styles.eyebrow}>Everything in its place</p><h2 id="features-title">A more beautiful way to plan the beginning.</h2><p>From the first announcement to the last photograph, keep the whole celebration connected.</p></div><div className={styles.featureGrid}>{features.map((feature) => <article className={styles.featureCard} key={feature.title}><span className="material-symbols-outlined" aria-hidden="true">{feature.icon}</span><h3>{feature.title}</h3><p>{feature.text}</p></article>)}</div></section>

      <section className={styles.stepsSection} id="how-it-works" aria-labelledby="steps-title"><div className={styles.sectionHeading}><p className={styles.eyebrow}>A little less to carry</p><h2 id="steps-title">From first thought to forever.</h2></div><div className={styles.stepsGrid}>{steps.map((step) => <article className={styles.step} key={step.number}><span>{step.number}</span><h3>{step.title}</h3><p>{step.text}</p></article>)}</div></section>

      <section className={styles.previewSection} id="preview" aria-labelledby="preview-title"><div className={styles.previewImage}><Image src={featuredImage} alt="Wedding celebration preview" fill sizes="(max-width: 800px) 100vw, 50vw" /></div><div className={styles.previewCopy}><p className={styles.eyebrow}>A glimpse of what is possible</p><h2 id="preview-title">Let the details feel like you.</h2><p>Your wedding website can hold the atmosphere of your celebration before the first guest arrives: your story, your places, your people, and every small detail worth remembering.</p><Link className={styles.textLink} href="/register">Create your wedding website <span aria-hidden="true">→</span></Link></div></section>

      <section className={styles.finalCta} aria-labelledby="cta-title"><p className={styles.script}>The beginning is yours.</p><h2 id="cta-title">Ready to make it beautiful?</h2><Link className={styles.primaryButton} href="/register">Create your wedding space <span aria-hidden="true">→</span></Link></section>
      <footer className={styles.footer}><span>Make My Marriage · Bespoke royal celebrations</span><div><a href="#features">The experience</a><a href="#how-it-works">How it works</a><Link href="/login">Sign in</Link></div></footer>
    </main>
  );
}
