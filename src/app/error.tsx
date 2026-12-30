"use client";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="module-page">
      <section className="module-panel">
        <h1>Something went wrong</h1>
        <p>Check your records before entering this again.</p>
        {error.digest && <p>Reference: {error.digest}</p>}
        <button type="button" onClick={reset}>Try again</button>
      </section>
    </main>
  );
}
