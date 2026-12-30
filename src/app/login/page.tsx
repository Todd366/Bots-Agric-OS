import Link from "next/link";
import { signIn } from "./actions";
import { Wheat, ShieldCheck } from "lucide-react";

const messages: Record<string, string> = {
  invalid: "The email or password could not be verified.",
  "not-configured": "Supabase is not connected. Add the project URL and publishable key to your environment.",
  callback: "The confirmation link could not be completed. Request a new link or contact your organisation owner.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="auth-screen">
      <section className="auth-card">
        <Link href="/" className="brand auth-brand"><span className="brand-mark"><Wheat size={23} /></span><span><strong>Badeti Farms</strong><small>FARM OPERATIONS</small></span></Link>
        <div className="eyebrow">SECURE WORKSPACE ACCESS</div>
        <h1>Sign in</h1>
        <p className="auth-intro">Use your individual account to access your organisation&apos;s farm workspace.</p>
        {error && <div className="auth-error" role="alert">{messages[error] ?? "Sign-in failed. Try again."}</div>}
        <form action={signIn} className="auth-form">
          <label htmlFor="email">Email address</label>
          <input id="email" name="email" type="email" autoComplete="email" required maxLength={254} />
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" autoComplete="current-password" required minLength={8} maxLength={128} />
          <button type="submit">Sign in to workspace</button>
        </form>
        <p className="auth-back"><Link href="/forgot-password">Forgot password?</Link></p>
        <p className="auth-back">Need an account? <Link href="/signup">Create one</Link></p>
        <div className="auth-security"><ShieldCheck size={17} /><span>Access is controlled by your organisation&apos;s membership and assigned role.</span></div>
        <Link href="/" className="auth-back">Return to overview</Link>
      </section>
    </main>
  );
}