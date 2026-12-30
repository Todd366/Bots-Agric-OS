import Link from "next/link";
import { requestReset } from "./actions";

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ sent?: string }> }) {
  const { sent } = await searchParams;
  return (
    <main className="auth-screen"><section className="auth-card">
      <h1>Reset password</h1>
      {sent ? <p role="status">If that account exists, a reset link has been emailed.</p> : (
        <form action={requestReset} className="auth-form">
          <label htmlFor="email">Email address</label>
          <input id="email" name="email" type="email" required maxLength={254} />
          <button type="submit">Send reset link</button>
        </form>
      )}
      <Link href="/login" className="auth-back">Back to sign in</Link>
    </section></main>
  );
}
