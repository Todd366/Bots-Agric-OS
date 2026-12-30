import Link from "next/link";

export default function NotFound() {
  return (
    <main className="module-page">
      <section className="module-panel">
        <h1>Page not found</h1>
        <Link href="/" className="back-link">Back to overview</Link>
      </section>
    </main>
  );
}
