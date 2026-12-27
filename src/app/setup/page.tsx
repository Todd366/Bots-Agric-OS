import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createWorkspace } from "./actions";
import { Wheat, ArrowLeft } from "lucide-react";

const errors: Record<string,string> = {
  invalid: "Check the organisation and farm details.",
  "not-configured": "Supabase is not connected. Add the environment variables first.",
  organization: "The organisation could not be created.",
  membership: "The owner membership could not be created. Contact the system administrator.",
  farm: "The farm could not be created. The organisation exists; retry by adding the farm from settings.",
};

export default async function SetupPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const supabase = await createClient();
  if (supabase) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) redirect("/login");
  }

  return <main className="auth-screen"><section className="auth-card setup-card">
    <Link href="/" className="brand auth-brand"><span className="brand-mark"><Wheat size={23} /></span><span><strong>Bots Agric OS</strong><small>WORKSPACE SETUP</small></span></Link>
    <div className="eyebrow">FIRST-TIME CONFIGURATION</div><h1>Create your workspace</h1>
    <p className="auth-intro">Create the organisation and its first farm. The signed-in account becomes the initial owner.</p>
    {error && <div className="auth-error" role="alert">{errors[error] ?? "Setup could not be completed."}</div>}
    <form action={createWorkspace} className="auth-form">
      <label htmlFor="organizationName">Organisation or farmers&apos; group name</label><input id="organizationName" name="organizationName" required minLength={2} maxLength={160} placeholder="e.g. Kgatleng Farmers Group" />
      <label htmlFor="farmName">First farm name</label><input id="farmName" name="farmName" required minLength={2} maxLength={120} placeholder="e.g. Mmopane Farm" />
      <div className="form-row"><div><label htmlFor="district">District</label><input id="district" name="district" maxLength={100} placeholder="District" /></div><div><label htmlFor="village">Village / locality</label><input id="village" name="village" maxLength={100} placeholder="Village" /></div></div>
      <button type="submit">Create organisation and farm</button>
    </form>
    <Link href="/" className="auth-back"><ArrowLeft size={14} /> Return to overview</Link>
  </section></main>;
}