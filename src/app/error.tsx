"use client";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  console.error("Application render error", error);

  return (
    <html lang="en">
      <body>
        <main className="page-shell">
          <section className="welcome-card">
            <p className="eyebrow">Something went wrong</p>
            <h1>Unable to load this page.</h1>
            <p>Please try again. If the problem continues, return later.</p>
            <button type="button" onClick={reset}>
              Try again
            </button>
          </section>
        </main>
      </body>
    </html>
  );
}
