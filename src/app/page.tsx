export default function HomePage() {
  return (
    <main className="page-shell">
      <section className="welcome-card" aria-labelledby="page-title">
        <p className="eyebrow">Make My Marriage</p>
        <h1 id="page-title">Project foundation is ready.</h1>
        <p>
          This is the initial application scaffold for the wedding planning and wedding website
          platform. Product features will be added as approved modules.
        </p>
        <a href="/api/v1/health">Check application health</a>
      </section>
    </main>
  );
}
