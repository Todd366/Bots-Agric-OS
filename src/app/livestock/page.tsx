import Link from "next/link";
import { ArrowLeft, Beef, Plus, ShieldCheck } from "lucide-react";
import { getWorkspaceContext } from "@/lib/workspace";
import { registerAnimal } from "./actions";

const errors: Record<string, string> = {
  invalid: "Check the required fields and entered values.",
  farm: "The selected farm is not available in this organisation.",
  duplicate: "That animal tag already exists in this organisation.",
  save: "The animal could not be saved. Check the database migration and your role permissions.",
};

export default async function LivestockPage({ searchParams }: { searchParams: Promise<{ error?: string; created?: string }> }) {
  const { error, created } = await searchParams;
  const workspace = await getWorkspaceContext();

  if (!workspace) {
    return <main className="module-page"><Link href="/" className="back-link"><ArrowLeft size={16} /> Back to overview</Link><section className="module-panel"><h1>Livestock register</h1><p>Connect the dedicated Supabase project before registering animals.</p><Link href="/setup" className="primary-link">Configure workspace</Link></section></main>;
  }

  const [{ data: animals, error: animalsError }, { count: totalCount }, { count: activeCount }, { data: parentCandidates }] = await Promise.all([
    workspace.supabase.from("animals").select("id, tag_number, name, species, breed, sex, status, date_of_birth, farm_id, created_at").eq("organization_id", workspace.organization.id).order("created_at", { ascending: false }).limit(100),
    workspace.supabase.from("animals").select("id", { count: "exact", head: true }).eq("organization_id", workspace.organization.id),
    workspace.supabase.from("animals").select("id", { count: "exact", head: true }).eq("organization_id", workspace.organization.id).eq("status", "active"),
    workspace.supabase.from("animals").select("id, tag_number, species, sex").eq("organization_id", workspace.organization.id).eq("status", "active").order("tag_number").limit(500),
  ]);

  const farmNames = new Map(workspace.farms.map((farm) => [farm.id, farm.name]));
  const formatter = new Intl.DateTimeFormat("en-BW", { dateStyle: "medium" });

  return <main className="module-page livestock-page">
    <Link href="/" className="back-link"><ArrowLeft size={16} /> Back to overview</Link>
    <div className="livestock-heading"><div><div className="eyebrow">BOTS AGRIC OS / {workspace.organization.name.toUpperCase()}</div><h1>Livestock register</h1><p>Individual animal identities, acquisition details and lifecycle records.</p></div><span className="build-status">LIVE DATABASE</span></div>

    {created && <div className="success-banner" role="status">Animal registered. Its initial lifecycle event and audit entry were recorded.</div>}
    {error && <div className="auth-error" role="alert">{errors[error] ?? "An error occurred."}</div>}
    {animalsError && <div className="auth-error" role="alert">The livestock register could not be loaded. Check database access policies.</div>}

    <div className="livestock-stats">
      <article><span>Animals registered</span><strong>{totalCount ?? 0}</strong><small>Across active farms</small></article>
      <article><span>Active animals</span><strong>{activeCount ?? 0}</strong><small>Current active status</small></article>
      <article><span>Farms in workspace</span><strong>{workspace.farms.length}</strong><small>{workspace.organization.currency_code} workspace</small></article>
    </div>

    <section className="module-panel register-panel">
      <div className="panel-title"><div><h2>Register an animal</h2><p>Required fields are marked with an asterisk.</p></div><span className="panel-icon"><Plus size={18} /></span></div>
      {workspace.farms.length === 0 ? <p className="muted">Add an active farm in workspace settings before registering animals.</p> : <form action={registerAnimal} className="animal-form">
        <div className="animal-form-grid">
          <label>Farm *<select name="farmId" required defaultValue={workspace.farms[0].id}>{workspace.farms.map((farm) => <option key={farm.id} value={farm.id}>{farm.name}</option>)}</select></label>
          <label>Animal tag / unique ID *<input name="tagNumber" required maxLength={80} placeholder="e.g. CATTLE-0001" /></label>
          <label>Species *<input name="species" required maxLength={80} placeholder="Cattle, goat, sheep, chicken..." /></label>
          <label>Animal name<input name="name" maxLength={120} placeholder="Optional name" /></label>
          <label>Breed<input name="breed" maxLength={100} placeholder="Breed or variety" /></label>
          <label>Sex<select name="sex" defaultValue="unknown"><option value="unknown">Unknown</option><option value="female">Female</option><option value="male">Male</option></select></label>
          <label>Date of birth<input name="dateOfBirth" type="date" /></label>
          <label>Mother (dam)<select name="motherId" defaultValue=""><option value="">Not recorded</option>{(parentCandidates ?? []).filter((animal) => animal.sex === "female").map((animal) => <option key={animal.id} value={animal.id}>{animal.tag_number} · {animal.species}</option>)}</select></label>
          <label>Father (sire)<select name="fatherId" defaultValue=""><option value="">Not recorded</option>{(parentCandidates ?? []).filter((animal) => animal.sex === "male").map((animal) => <option key={animal.id} value={animal.id}>{animal.tag_number} · {animal.species}</option>)}</select></label>
          <label>Acquisition date<input name="acquiredAt" type="date" /></label>
          <label>Purchase price ({workspace.organization.currency_code})<input name="acquisitionPrice" type="number" min="0" step="0.01" inputMode="decimal" placeholder="0.00" /></label>
          <label className="full-field">Notes<textarea name="notes" rows={3} maxLength={2000} placeholder="Identification marks, source, documents or other relevant notes..." /></label>
        </div>
        <div className="form-actions"><span>Registration creates an initial birth, purchase or note event.</span><button type="submit">Save animal <Plus size={15} /></button></div>
      </form>}
    </section>

    <section className="module-panel animal-list-panel">
      <div className="panel-title"><div><h2>Registered animals</h2><p>Showing the latest 100 records in this organisation.</p></div><span className="panel-icon"><Beef size={18} /></span></div>
      {!animals?.length ? <div className="empty-state"><Beef size={25} /><b>No animals registered yet</b><span>Use the registration form above to add the first animal.</span></div> : <div className="table-scroll"><table className="animal-table"><thead><tr><th>Animal</th><th>Species / breed</th><th>Farm</th><th>Sex</th><th>Date of birth</th><th>Status</th></tr></thead><tbody>{animals.map((animal) => <tr key={animal.id}><td><Link href={"/livestock/" + animal.id} className="animal-record-link"><b>{animal.tag_number}</b><small>{animal.name || "No name assigned"}</small></Link></td><td>{animal.species}<small>{animal.breed || "Breed not recorded"}</small></td><td>{farmNames.get(animal.farm_id) ?? "Unknown farm"}</td><td className="capitalize">{animal.sex}</td><td>{animal.date_of_birth ? formatter.format(new Date(animal.date_of_birth + "T00:00:00")) : "—"}</td><td><span className={"animal-status " + animal.status}>{animal.status}</span></td></tr>)}</tbody></table></div>}
    </section>
    <div className="livestock-footnote"><ShieldCheck size={15} /> Access is restricted by organisation membership. Historical lifecycle changes are recorded separately from the current animal profile.</div>
  </main>;
}
