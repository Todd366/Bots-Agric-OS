import Link from "next/link";
import { ArrowLeft, MapPin, Plus, Save, ShieldCheck, Wheat } from "lucide-react";
import { getWorkspaceContext } from "@/lib/workspace";
import { createFarm, updateFarm } from "./actions";

const errors: Record<string, string> = {
  invalid: "Enter a farm name between 2 and 120 characters. Location fields must stay within their limits.",
  permission: "Only organisation owners, administrators and farm managers can manage farm locations.",
  duplicate: "A farm with that name already exists in this organisation.",
  create: "The farm could not be created. Check the fields and your access.",
  update: "The farm could not be updated. Check the fields and your access.",
  "not-found": "That farm is no longer available in this organisation.",
};

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; created?: string; updated?: string }>;
}) {
  const { error, created, updated } = await searchParams;
  const workspace = await getWorkspaceContext();
  if (!workspace) return <main className="module-page"><Link href="/" className="back-link"><ArrowLeft size={16} /> Back to overview</Link><section className="module-panel"><h1>Farm settings</h1><p>Connect Supabase and create an organisation before managing farm locations.</p></section></main>;

  const { data: farms, error: farmError } = await workspace.supabase.from("farms")
    .select("id, name, district, village, location_notes, is_active, created_at")
    .eq("organization_id", workspace.organization.id)
    .order("name");
  const canManage = ["owner", "admin", "farm_manager"].includes(workspace.membership.role);

  return <main className="module-page farm-settings-page">
    <Link href="/" className="back-link"><ArrowLeft size={16} /> Back to overview</Link>
    <div className="livestock-heading"><div><div className="eyebrow">BOTS AGRIC OS / {workspace.organization.name.toUpperCase()}</div><h1>Farm settings</h1><p>Manage locations inside this organisation. Farm records remain under the same organisation and access boundary.</p></div><span className="build-status">MULTI-FARM</span></div>
    {created && <div className="success-banner" role="status">Farm created successfully.</div>}
    {updated && <div className="success-banner" role="status">Farm details updated.</div>}
    {error && <div className="auth-error" role="alert">{errors[error] ?? "An error occurred while managing farms."}</div>}
    {farmError && <div className="auth-error" role="alert">Farm locations could not be loaded. Check organisation membership and database policies.</div>}

    {canManage && <section className="module-panel">
      <div className="panel-title"><div><h2>Add a farm location</h2><p>Create another farm within {workspace.organization.name}.</p></div><span className="panel-icon"><Plus size={18} /></span></div>
      <form action={createFarm} className="farm-form">
        <label>Farm name *<input name="name" required minLength={2} maxLength={120} placeholder="e.g. North Farm" /></label>
        <label>District<input name="district" maxLength={100} placeholder="District" /></label>
        <label>Village / locality<input name="village" maxLength={100} placeholder="Village or locality" /></label>
        <label className="farm-form-wide">Location notes<textarea name="locationNotes" maxLength={500} rows={2} placeholder="Directions, access notes or local reference" /></label>
        <button type="submit">Create farm <Plus size={15} /></button>
      </form>
    </section>}

    <section className="module-panel">
      <div className="panel-title"><div><h2>Organisation farms</h2><p>{farms?.length ?? 0} farm locations registered. Inactive locations remain visible for record history.</p></div><span className="panel-icon"><Wheat size={18} /></span></div>
      {!farms?.length ? <div className="empty-state"><MapPin size={24} /><b>No farms registered</b><span>Create the first farm location for this organisation.</span></div> : <div className="farm-list">{farms.map((farm) => <article className="farm-card" key={farm.id}>
        <div className="farm-card-heading"><div><b>{farm.name}</b><small><MapPin size={12} /> {[farm.village, farm.district].filter(Boolean).join(", ") || "Location not specified"}</small></div><span className={"animal-status " + (farm.is_active ? "active" : "missing")}>{farm.is_active ? "Active" : "Inactive"}</span></div>
        {farm.location_notes && <p className="farm-location-notes">{farm.location_notes}</p>}
        {canManage && farm.is_active && <details className="farm-edit-details"><summary>Edit farm details</summary><form action={updateFarm} className="farm-form"><input type="hidden" name="farmId" value={farm.id} /><label>Farm name *<input name="name" required minLength={2} maxLength={120} defaultValue={farm.name} /></label><label>District<input name="district" maxLength={100} defaultValue={farm.district ?? ""} /></label><label>Village / locality<input name="village" maxLength={100} defaultValue={farm.village ?? ""} /></label><label className="farm-form-wide">Location notes<textarea name="locationNotes" maxLength={500} rows={2} defaultValue={farm.location_notes ?? ""} /></label><button type="submit">Save farm details <Save size={15} /></button></form></details>}
      </article>)}</div>}
    </section>
    <div className="livestock-footnote"><ShieldCheck size={15} /> Farm deletion and deactivation are deliberately unavailable in this screen. Animal records and lifecycle history must be reassigned or retained before a location can safely be retired.</div>
  </main>;
}
