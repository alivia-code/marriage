import styles from "../styles/public-landing-page.module.css";

const celebrations = [
  { day: "12", title: "Mehendi by the Lake", details: "4:00 PM · The Lakeside Terrace" },
  { day: "13", title: "Sangeet Night", details: "7:30 PM · The Palace Courtyard" },
  { day: "14", title: "Wedding Ceremony", details: "5:00 PM · Jagmandir Island" },
];

const responses = [
  { name: "Meera Sharma", attending: true },
  { name: "Kabir Kapoor", attending: true },
  { name: "Ishita Rao", attending: false },
];

export function WorkspacePreview() {
  const stats = [
    { label: "Events", count: celebrations.length, icon: "calendar_month" },
    { label: "Guests", count: responses.length, icon: "group" },
    { label: "Attending", count: responses.filter((guest) => guest.attending).length, icon: "how_to_reg" },
  ];

  return (
    <section className={styles.workspaceSection} id="workspace" aria-labelledby="workspace-title">
      <header className={styles.sectionHeading}>
        <h2 id="workspace-title">A look inside your workspace</h2>
        <p>See your schedule and guest responses together, even as plans change.</p>
      </header>
      <figure className={styles.workspaceFrame}>
        <figcaption className={styles.workspaceBar}>
          <span>Wedding workspace</span>
          <span className={styles.demoLabel}>Demo data</span>
        </figcaption>
        <div className={styles.workspaceSurface}>
          <aside className={styles.workspaceSidebar} aria-hidden="true">
            <span className={styles.workspaceMonogram}>A<span>&amp;</span>R</span>
            <ul>
              <li><span className="material-symbols-outlined">grid_view</span>Overview</li>
              <li><span className="material-symbols-outlined">calendar_month</span>Events</li>
              <li><span className="material-symbols-outlined">group</span>Guests</li>
              <li><span className="material-symbols-outlined">mail</span>Invitations</li>
            </ul>
          </aside>
          <div className={styles.workspaceContent}>
            <header className={styles.workspaceWedding}>
              <h3>Aarav &amp; Riya’s Wedding</h3>
              <p>14 February 2027 · Udaipur, Rajasthan</p>
            </header>
            <dl className={styles.workspaceStats}>
              {stats.map(({ label, count, icon }) => (
                <div key={label}>
                  <dt><span>{label}</span><span className="material-symbols-outlined" aria-hidden="true">{icon}</span></dt>
                  <dd>{count}</dd>
                </div>
              ))}
            </dl>
            <div className={styles.workspacePanels}>
              <div className={styles.workspacePanel}>
                <h4>Upcoming celebrations</h4>
                <ul>
                  {celebrations.map(({ day, title, details }) => (
                    <li key={title}>
                      <time className={styles.workspaceDate} dateTime={`2027-02-${day}`}><span>Feb</span>{day}</time>
                      <div><strong>{title}</strong><small>{details}</small></div>
                    </li>
                  ))}
                </ul>
              </div>
              <div className={styles.workspacePanel}>
                <h4>Guest responses</h4>
                <ul>
                  {responses.map(({ name, attending }) => (
                    <li className={styles.workspaceResponse} key={name}>
                      <strong>{name}</strong>
                      <span className={styles.responseStatus} data-attending={attending}>{attending ? "Attending" : "Awaiting RSVP"}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </figure>
    </section>
  );
}
