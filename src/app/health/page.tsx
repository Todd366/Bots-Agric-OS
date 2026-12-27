import Link from "next/link";
import { ArrowLeft, CalendarClock, ClipboardPlus, HeartPulse, Syringe } from "lucide-react";
import { getWorkspaceContext } from "@/lib/workspace";
import { recordHealthEvent } from "./actions";

const errors: Record<string, string> = {
  invalid: "Check the health record fields and dates.",
  permission: "Your role does not have permission to record health events.",
  animal: "Select an animal in this organisation.",
  save: "The health record could not be saved. Check the database migration and permissions.",
};

const labels: Record<string, string> = {
  vaccination: "Vaccination",
  treatment: "Treatment",
  checkup: "Health check",
  illness: "Illness",
  injury: "Injury",
  other: "Other",
};

export default async function HealthPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; created?: string }>;
}) {
  const { error, created } = await searchParams;
  const workspace = await getWorkspaceContext();

  if (!workspace) {
    return <main className="module-page"><Link href="/" className="back-link"><ArrowLeft size={16} /> Back to overview</Link><section className="module-panel"><h1>Animal health</h1><p>Connect Supabase to manage health records.</p></section></main>;
  }

  const [{ data: animals }, { data: records, error: recordsError }, { data: schedule, error: scheduleError }] = await Promise.all([
    workspace.supabase.from("animals").select("id, tag_number, name, species, status").eq("organization_id", workspace.organization.id).order("tag_number").limit(1000),
    workspace.supabase.from("health_records").select("id, animal_id, record_type, treatment_name, medicine, dosage, administered_at, next_due_at, veterinarian, notes, created_at").eq("organization_id", workspace.organization.id).order("administered_at", { ascending: false }).limit(200),
    workspace.supabase.from("health_schedule").select("id, animal_id, record_type, treatment_name, medicine, next_due_at, due_status").eq("organization_id", workspace.organization.id).order("next_due_at").limit(500),
  ]);

  const animalNames = new Map((animals ?? []).map((animal) => [animal.id, animal.name ? animal.tag_number + " · " + animal.name : animal.tag_number]));
  const dueRecords = schedule ?? [];
  const formatter = new Intl.DateTimeFormat("en-BW", { dateStyle: "medium", timeZone: "Africa/Gaborone" });
  const canRecord = ["owner", "admin", "farm_manager", "veterinarian"].includes(workspace.membership.role);

  return <main className="module-page health-page">
    <Link href="/" className="back-link"><ArrowLeft size={16} /> Back to overview</Link>
    <div className="livestock-heading"><div><div className="eyebrow">BOTS AGRIC OS / {workspace.organization.name.toUpperCase()}</div><h1>Animal health</h1><p>Vaccinations, treatments, veterinary checks and follow-up schedules.</p></div><span className="build-status">LIVE DATABASE</span></div>

    {created && <div className="success-banner" role="status">Health event recorded and added to the animal&apos;s history.</div>}
    {error && <div className="auth-error" role="alert">{errors[error] ?? "An error occurred."}</div>}
    {recordsError && <div className="auth-error" role="alert">Health records could not be loaded. Check database access policies.</div>}

    <div className="livestock-stats">
      <article><span>Health records</span><strong>{records?.length ?? 0}</strong><small>Latest 200 events</small></article>
      <article><span>Animals with active records</span><strong>{new Set((records ?? []).map((record) => record.animal_id)).size}</strong><small>Recorded health activity</small></article>
      <article><span>Overdue follow-ups</span><strong>{dueRecords.filter((record) => record.due_status === "overdue").length}</strong><small>Past the scheduled date</small></article>
    </div>

    {canRecord && <section className="module-panel">
      <div className="panel-title"><div><h2>Record health event</h2><p>Each record is permanently attached to one animal and appears in its health history.</p></div><span className="panel-icon"><ClipboardPlus size={18} /></span></div>
      <form action={recordHealthEvent} className="health-form">
        <label>Animal *<select name="animalId" required defaultValue=""><option value="" disabled>Select animal</option>{(animals ?? []).filter((animal) => animal.status === "active").map((animal) => <option key={animal.id} value={animal.id}>{animal.tag_number} · {animal.species}{animal.name ? " · " + animal.name : ""}</option>)}</select></label>
        <label>Record type *<select name="recordType" defaultValue="vaccination"><option value="vaccination">Vaccination</option><option value="treatment">Treatment</option><option value="checkup">Health check</option><option value="illness">Illness</option><option value="injury">Injury</option><option value="other">Other</option></select></label>
        <label>Treatment / procedure<input name="treatmentName" maxLength={160} placeholder="e.g. Foot-and-mouth vaccination" /></label>
        <label>Medicine<input name="medicine" maxLength={160} placeholder="Medicine or vaccine name" /></label>
        <label>Dosage<input name="dosage" maxLength={120} placeholder="Dose and route" /></label>
        <label>Administered / checked on *<input name="administeredOn" type="date" required /></label>
        <label>Next due date<input name="nextDueOn" type="date" /></label>
        <label>Veterinarian / administrator<input name="veterinarian" maxLength={160} placeholder="Name of practitioner" /></label>
        <label className="health-full-field">Notes<textarea name="notes" rows={3} maxLength={2000} placeholder="Symptoms, diagnosis, batch number, reaction or follow-up instructions..." /></label>
        <div className="health-full-field health-form-actions"><span>Recorded by: {workspace.user.email ?? "Signed-in user"}</span><button type="submit">Save health record <Syringe size={15} /></button></div>
      </form>
    </section>}

    <section className="module-panel">
      <div className="panel-title"><div><h2>Upcoming follow-ups</h2><p>Database-calculated upcoming, due-soon and overdue dates. A due-soon reminder is within 30 days.</p></div><span className="panel-icon"><CalendarClock size={18} /></span></div>
      {!dueRecords.length ? <div className="empty-state"><CalendarClock size={24} /><b>No follow-ups scheduled</b><span>Add a next due date when recording a vaccination or treatment.</span></div> : <div className="table-scroll"><table className="animal-table"><thead><tr><th>Due date</th><th>Animal</th><th>Health event</th><th>Medicine</th></tr></thead><tbody>{dueRecords.map((record) => <tr key={record.id}><td><span className={"animal-status " + record.due_status}>{formatter.format(new Date(record.next_due_at))}</span></td><td><Link className="animal-record-link" href={"/livestock/" + record.animal_id}>{animalNames.get(record.animal_id) ?? "Animal record"}</Link></td><td>{labels[record.record_type] ?? record.record_type}<small>{record.treatment_name ?? "No procedure specified"}</small></td><td>{record.medicine ?? "—"}</td></tr>)}</tbody></table></div>}{scheduleError && <div className="auth-error" role="alert">The reminder schedule could not be loaded. Apply the latest database migration.</div>}
    </section>

    <section className="module-panel">
      <div className="panel-title"><div><h2>Recent health activity</h2><p>Latest 200 health records in this organisation.</p></div><span className="panel-icon"><HeartPulse size={18} /></span></div>
      {!records?.length ? <div className="empty-state"><HeartPulse size={24} /><b>No health records yet</b><span>Record the first vaccination, treatment or veterinary check.</span></div> : <div className="table-scroll"><table className="animal-table"><thead><tr><th>Date</th><th>Animal</th><th>Type</th><th>Medicine / procedure</th><th>Dosage</th></tr></thead><tbody>{records.map((record) => <tr key={record.id}><td>{formatter.format(new Date(record.administered_at))}</td><td><Link className="animal-record-link" href={"/livestock/" + record.animal_id}>{animalNames.get(record.animal_id) ?? "Animal record"}</Link></td><td>{labels[record.record_type] ?? record.record_type}</td><td>{record.treatment_name ?? record.medicine ?? "—"}</td><td>{record.dosage ?? "—"}</td></tr>)}</tbody></table></div>}
    </section>
    <div className="livestock-footnote"><HeartPulse size={15} /> Health records are stored per organisation. Each event is included in the audit ledger and linked to the individual animal.</div>
  </main>;
}
