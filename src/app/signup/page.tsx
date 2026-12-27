import Link from "next/link";
import { signUp } from "./actions";
import { Wheat, ShieldCheck } from "lucide-react";

const messages: Record<string, string> = {
  invalid: "Enter a name, valid email and password of at least 8 characters.",
  "not-configured": "Supabase is not connected. Account creation is unavailable until the project is configured.",
  "callback-not-configured": "Set NEXT_PUBLIC_SITE_URL and allow-list the /auth/callback URL in Supabase Auth settings.",
  signup: "The account could not be created. Check the details or try another email address.",
};

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; "check-email"?: string }>;
}) {
  const { error, "check-email": checkEmail } = await searchParams;
  return <main className="auth-screen">
    <section className="auth-card">
      <Link href="/" className="brand auth-brand"><span className="brand-mark"><Wheat size={23} /></span><span><strong>Bots Agric OS</strong><small>FARM OPERATIONS</small></span></Link>
      <div className="eyebrow">INDIVIDUAL ACCOUNT</div>
      <h1>Create account</h1>
      <p className="auth-intro">Create your own secure login. An organisation owner must add your account to a farm workspace before you can access its records.</p>
      {error && <div className="auth-error" role="alert">{messages[error] ?? "Account creation failed."}</div>}
      {checkEmail && <div className="success-banner" role="status">If the address can be registered, check your email for the confirmation link. After confirming, sign in and open My account to copy your user ID for the organisation owner.</div>}
      <form action={signUp} className="auth-form">
        <label htmlFor="displayName">Full name</label>
        <input id="displayName" name="displayName" type="text" autoComplete="name" required minLength={2} maxLength={100} />
        <label htmlFor="email">Email address</label>
        <input id="email" name="email" type="email" autoComplete="email" required maxLength={254} />
        <label htmlFor="password">Password</label>
        <input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} />
        <button type="submit">Create individual account</button>
      </form>
      <div className="auth-security"><ShieldCheck size={17} /><span>Creating an account does not grant access to any organisation. Access requires an explicit membership.</span></div>
      <p className="auth-back">Already registered? <Link href="/login">Sign in</Link></p>
    </section>
  </main>;
}
