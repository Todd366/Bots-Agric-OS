import Link from "next/link";
import { ArrowLeft, Baby, CalendarCheck, Dna, GitBranch, Plus } from "lucide-react";
import { getWorkspaceContext } from "@/lib/workspace";
import { recordBreeding, updateBreedingOutcome } from "./actions";

const errors: Record<string, string> = {
  invalid: "Check the selected animals and entered dates.",
  permission: "Your role does not have permission to manage breeding records.",
  farm: "Choose an active farm in this organisation.",
  female: "The selected dam must be a female animal in this organisation.",
  male: "The selected sire must be a male animal in this organisation.",
  save: "The breeding record could not be saved. Check database migrations and permissions.",
  outcome: "The breeding outcome could not be updated.",
};
const outcomes: Record<string, string> = {
  pending: "Pending",
  confirmed_pregnant: "Pregnancy confirmed",
  not_pregnant: "Not pregnant",
  birth: "Birth",
  unsuccessful: "Unsuccessful",
  unknown: "Unknown",
};

export default async function BreedingPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; created?: string; updated?: string }>;
}) {
  const { error, created, updated } = await searchParams;
  const workspace = await getWorkspaceContext();

  if (!workspace) {
    return <main className="module-page"><Link href="/" className="back-link"><ArrowLeft size={16} /> Back to overview</Link><section className="module-panel"><h1>Breeding & reproduction</h1><p>Connect Supabase to manage breeding records.</p></section></main>;
  }

  const [{ data: animals }, { data: records, error: recordsError }] = await Promise.all([
    workspace.supabase.from("animals").select("id, tag_number, name, species, sex, status").eq("organization_id", workspace.organization.id).order("tag_number").limit(1500),
    workspace.supabase.from("breeding_records").select("id, farm_id, female_animal_id, male_animal_id, breeding_date, expected_check_date, expected_birth_date, checked_at, outcome, notes, created_at").eq("organization_id", workspace.organization.id).order("breeding_date", { ascending: false }).limit(300),
  ]);

  const animalNames = new Map((animals ?? []).map((animal) => [animal.id, animal.name ? animal.tag_number + " · " + animal.name : animal.tag_number]));
  const farmNames = new Map(workspace.farms.map((farm) => [farm.id, farm.name]));
  const formatter = new Intl.DateTimeFormat("en-BW", { dateStyle: "medium", timeZone: "Africa/Gaborone" });
  const pending = (records ?? []).filter((record) => record.outcome === "pending").length;
  const confirmed = (records ?? []).filter((record) => record.outcome === "confirmed_pregnant").length;
  const canManage = ["owner", "admin", "farm_manager", "worker"].includes(workspace.membership.role);

  return <main className="module-page breeding-page">
    <Link href="/" className="back-link"><ArrowLeft size={16} /> Back to overview</Link>
    <div className="livestock-heading"><div><div className="eyebrow">BOTS AGRIC OS / {workspace.organization.name.toUpperCase()}</div><h1>Breeding & reproduction</h1><p>Breeding events, pregnancy checks, outcomes and animal lineage.</p></div><span className="build-status">LIVE DATABASE</span></div>

    {created && <div className="success-banner" role="status">Breeding event recorded.</div>}
    {updated && <div className="success-banner" role="status">Breeding outcome updated and audit history retained.</div>}
    {error && <div className="auth-error" role="alert">{errors[error] ?? "An error occurred."}</div>}
    {recordsError && <div className="auth-error" role="alert">Breeding records could not be loaded. Check database access policies.</div>}

    <div className="livestock-stats">
      <article><span>Breeding records</span><strong>{records?.length ?? 0}</strong><small>Latest 300 attempts</small></article>
      <article><span>Awaiting outcome</span><strong>{pending}</strong><small>Pregnancy check or outcome pending</small></article>
      <article><span>Pregnancy confirmed</span><strong>{confirmed}</strong><small>Confirmed records</small></article>
    </div>

    {canManage && <section className="module-panel">
      <div className="panel-title"><div><h2>Record breeding event</h2><p>Female and male parents must already exist in this organisation.</p></div><span className="panel-icon"><Plus size={18} /></span></div>
      <form action={recordBreeding} className="breeding-form">
        <label>Farm *<select name="farmId" required defaultValue={workspace.farms[0]?.id ?? ""}>{workspace.farms.map((farm) => <option key={farm.id} value={farm.id}>{farm.name}</option>)}</select></label>
        <label>Female parent / dam *<select name="femaleAnimalId" required defaultValue=""><option value="" disabled>Select female animal</option>{(animals ?? []).filter((animal) => animal.status === "active" && animal.sex === "female").map((animal) => <option key={animal.id} value={animal.id}>{animal.tag_number} · {animal.species}</option>)}</select></label>
        <label>Male parent / sire<select name="maleAnimalId" defaultValue=""><option value="">Unknown / not recorded</option>{(animals ?? []).filter((animal) => animal.status === "active" && animal.sex === "male").map((animal) => <option key={animal.id} value={animal.id}>{animal.tag_number} · {animal.species}</option>)}</select></label>
        <label>Breeding date *<input name="breedingDate" type="date" required /></label>
        <label>Expected pregnancy check<input name="expectedCheckDate" type="date" /></label>
        <label>Expected birth / hatch date<input name="expectedBirthDate" type="date" /></label>
        <label className="breeding-full-field">Notes<textarea name="notes" rows={3} maxLength={2000} placeholder="Method, pairing, batch or supporting details..." /></label>
        <div className="breeding-full-field breeding-form-actions"><span>New records start with a pending outcome.</span><button type="submit">Save breeding event <Dna size={15} /></button></div>
      </form>
    </section>}

    <section className="module-panel">
      <div className="panel-title"><div><h2>Breeding register</h2><p>Each mating attempt is a separate auditable record.</p></div><span className="panel-icon"><GitBranch size={18} /></span></div>
      {!records?.length ? <div className="empty-state"><Baby size={24} /><b>No breeding records yet</b><span>Record the first breeding event to begin tracking outcomes.</span></div> : <div className="breeding-record-list">{records.map((record) => <article className="breeding-record" key={record.id}>
        <div className="breeding-record-top"><div><b>{animalNames.get(record.female_animal_id) ?? "Dam record"}</b><small>Dam · {farmNames.get(record.farm_id) ?? "Farm"}</small></div><span className={"animal-status " + record.outcome}>{outcomes[record.outcome ?? "unknown"] ?? "Unknown"}</span></div>
        <div className="breeding-parent-line"><span>Sire</span><b>{record.male_animal_id ? animalNames.get(record.male_animal_id) ?? "Sire record" : "Not recorded"}</b></div>
        <div className="breeding-dates"><div><small>Breeding date</small><b>{formatter.format(new Date(record.breeding_date + "T00:00:00"))}</b></div><div><small>Expected check</small><b>{record.expected_check_date ? formatter.format(new Date(record.expected_check_date + "T00:00:00")) : "Not set"}</b></div><div><small>Expected birth / hatch</small><b>{record.expected_birth_date ? formatter.format(new Date(record.expected_birth_date + "T00:00:00")) : "Not set"}</b></div></div>
        {record.notes && <p className="breeding-notes">{record.notes}</p>}
        {canManage && <form action={updateBreedingOutcome} className="breeding-outcome-form"><input type="hidden" name="recordId" value={record.id} /><label>Outcome<select name="outcome" defaultValue={record.outcome ?? "pending"}>{Object.entries(outcomes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>Check date<input name="checkedAt" type="date" defaultValue={record.checked_at ?? ""} /></label><button type="submit"><CalendarCheck size={14} /> Update outcome</button></form>}
      </article>)}</div>}
    </section>
    <div className="livestock-footnote"><GitBranch size={15} /> Parentage is stored on the individual animal profile. Record offspring through livestock registration using the dam and sire fields to connect lineage.</div>
  </main>;
}
