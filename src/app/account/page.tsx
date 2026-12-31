import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ShieldCheck, UserCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/server";

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ created?: string }>;
}) {
  const { created } = await searchParams;
  const supabase = await createClient();
  if (!supabase) redirect("/login?error=not-configured");
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect("/login");

  const displayName = typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : "Account holder";
  return <main className="module-page account-page">
    <Link href="/" className="back-link"><ArrowLeft size={16} /> Back to overview</Link>
    <div className="livestock-heading"><div><div className="eyebrow">BADETI FARMS / PERSONAL ACCOUNT</div><h1>My account</h1><p>Your individual login and organisation membership details.</p></div><span className="build-status">AUTHENTICATED</span></div>
    {created && <div className="success-banner" role="status">Your account is registered.</div>}
    <section className="module-panel">
      <p><b>Setting up a new farm?</b> <Link href="/setup">Create your workspace</Link>. You become the owner and need no user ID.</p>
    </section>
    <section className="module-panel">
      <div className="panel-title"><div><h2>Account identity</h2><p>Your account credentials are private and must never be shared.</p></div><span className="panel-icon"><UserCircle size={18} /></span></div>
      <dl className="animal-facts account-facts">
        <div><dt>Display name</dt><dd>{displayName}</dd></div>
        <div><dt>Email address</dt><dd>{user.email ?? "Unavailable"}</dd></div>
        <div className="account-id"><dt>Supabase user ID</dt><dd><code>{user.id}</code></dd></div>
      </dl>
      <p className="team-access-note">Staff only: to join a farm that already exists, share only the user ID above with its owner or administrator. They can add your existing account and assign a role. Do not share your password, email confirmation link or recovery codes.</p>
    </section>
    <div className="livestock-footnote"><ShieldCheck size={15} /> Authentication and organisation permissions are separate. Your account has no farm data access until a membership is created.</div>
  </main>;
}
