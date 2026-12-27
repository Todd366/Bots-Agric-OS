import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldCheck, Wheat } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { setPassword } from "./actions";

const messages: Record<string, string> = {
  invalid: "Passwords must match and contain at least 8 characters.",
  update: "The password could not be updated. Try again.",
};

export default async function SetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const supabase = await createClient();
  if (!supabase) redirect("/login?error=not-configured");
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) redirect("/login");

  return <main className="auth-screen">
    <section className="auth-card">
      <Link href="/" className="brand auth-brand"><span className="brand-mark"><Wheat size={23} /></span><span><strong>Bots Agric OS</strong><small>FARM OPERATIONS</small></span></Link>
      <div className="eyebrow">COMPLETE ACCOUNT SETUP</div>
      <h1>Set your password</h1>
      <p className="auth-intro">Your invitation has been confirmed. Choose a password to finish setting up your account.</p>
      {error && <div className="auth-error" role="alert">{messages[error] ?? "Password setup failed."}</div>}
      <form action={setPassword} className="auth-form">
        <label htmlFor="password">New password</label>
        <input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} />
        <label htmlFor="confirmPassword">Confirm password</label>
        <input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" required minLength={8} maxLength={128} />
        <button type="submit">Save password and continue</button>
      </form>
      <div className="auth-security"><ShieldCheck size={17} /><span>Your password is managed by Supabase Auth. Organisation access is still limited by your assigned role.</span></div>
    </section>
  </main>;
}
