import Link from "next/link";
import { ArrowLeft, Activity, Scale, TrendingUp } from "lucide-react";
import { getWorkspaceContext } from "@/lib/workspace";
import { recordWeight } from "./actions";

const errors: Record<string, string> = {
  invalid: "Enter a valid animal, measurement date and positive weight. Body condition score must be from 1 to 5 in 0.5 steps.",
  permission: "Your role does not have permission to record animal weights.",
  animal: "Select an animal in this organisation.",
  duplicate: "A weight measurement already exists for this animal on that date.",
  save: "The weight record could not be saved. Check database permissions.",
};

export default async function GrowthPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; created?: string }>;
}) {
  const { error, created } = await searchParams;
  const workspace = await getWorkspaceContext();
  if (!workspace) {
    return <main className="module-page"><Link href="/" className="back-link"><ArrowLeft size={16} /> Back to overview</Link><section className="module-panel"><h1>Growth & weights</h1><p>Connect Supabase to record animal weights.</p></section></main>;
  }

  const [{ data: animals }, { data: records, error: recordsError }] = await Promise.all([
    workspace.supabase.from("animals").select("id, tag_number, name, species, status").eq("organization_id", workspace.organization.id).order("tag_number").limit(1500),
    workspace.supabase.from("weight_records").select("id, animal_id, measured_at, weight_kg, body_condition_score, notes").eq("organization_id", workspace.organization.id).order("measured_at", { ascending: false }).limit(500),
  ]);

  const animalNames = new Map((animals ?? []).map((animal) => [animal.id, animal.name ? animal.tag_number + " · " + animal.name : animal.tag_number]));
  const activeAnimals = (animals ?? []).filter((animal) => animal.status === "active");
  const grouped = new Map<string, NonNullable<typeof records>>();
  for (const record of records ?? []) {
    const current = grouped.get(record.animal_id) ?? [];
    current.push(record);
    grouped.set(record.animal_id, current);
  }
  const series = [...grouped.entries()].map(([animalId, entries]) => {
    const ordered = [...entries].sort((a, b) => a.measured_at.localeCompare(b.measured_at)).slice(-8);
    const values = ordered.map((item) => Number(item.weight_kg));
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;
    const points = values.map((value, index) => {
      const x = ordered.length === 1 ? 60 : (index / (ordered.length - 1)) * 120;
      const y = 27 - ((value - min) / range) * 22;
      return x + "," + y;
    }).join(" ");
    const latest = entries[0];
    const first = ordered[0];
    const change = Number(latest.weight_kg) - Number(first.weight_kg);
    return { animalId, label: animalNames.get(animalId) ?? "Animal record", points, latest: Number(latest.weight_kg), change, count: entries.length };
  }).sort((a, b) => b.count - a.count).slice(0, 12);

  const latestByAnimal = [...grouped.values()].map((items) => items[0]);
  const averageLatest = latestByAnimal.length
    ? latestByAnimal.reduce((sum, item) => sum + Number(item.weight_kg), 0) / latestByAnimal.length
    : 0;
  const formatter = new Intl.DateTimeFormat("en-BW", { dateStyle: "medium", timeZone: "Africa/Gaborone" });
  const canRecord = ["owner", "admin", "farm_manager", "worker"].includes(workspace.membership.role);

  return <main className="module-page growth-page">
    <Link href="/" className="back-link"><ArrowLeft size={16} /> Back to overview</Link>
    <div className="livestock-heading"><div><div className="eyebrow">BOTS AGRIC OS / {workspace.organization.name.toUpperCase()}</div><h1>Growth & weights</h1><p>Individual measurements, body condition and weight trends.</p></div><span className="build-status">LIVE DATABASE</span></div>
    {created && <div className="success-banner" role="status">Weight measurement recorded.</div>}
    {error && <div className="auth-error" role="alert">{errors[error] ?? "An error occurred."}</div>}
    {recordsError && <div className="auth-error" role="alert">Weight history could not be loaded. Check database access policies.</div>}

    <div className="livestock-stats">
      <article><span>Measurements</span><strong>{records?.length ?? 0}</strong><small>Latest 500 records</small></article>
      <article><span>Animals weighed</span><strong>{grouped.size}</strong><small>With at least one measurement</small></article>
      <article><span>Average latest weight</span><strong>{averageLatest.toFixed(1)} kg</strong><small>Across measured animals</small></article>
    </div>

    {canRecord && <section className="module-panel">
      <div className="panel-title"><div><h2>Record animal weight</h2><p>One measurement per animal per date; corrections are recorded as new dated measurements.</p></div><span className="panel-icon"><Scale size={18} /></span></div>
      <form action={recordWeight} className="growth-form">
        <label>Animal *<select name="animalId" required defaultValue=""><option value="" disabled>Select animal</option>{activeAnimals.map((animal) => <option key={animal.id} value={animal.id}>{animal.tag_number} · {animal.species}</option>)}</select></label>
        <label>Measurement date *<input name="measuredAt" type="date" required /></label>
        <label>Weight (kg) *<input name="weightKg" type="number" min="0.01" max="100000" step="0.01" required inputMode="decimal" placeholder="e.g. 245.50" /></label>
        <label>Body condition score (1–5)<select name="bodyConditionScore" defaultValue=""><option value="">Not recorded</option>{[1,1.5,2,2.5,3,3.5,4,4.5,5].map((score) => <option key={score} value={score}>{score.toFixed(1)}</option>)}</select></label>
        <label className="growth-full-field">Notes<textarea name="notes" rows={3} maxLength={2000} placeholder="Scale, measurement conditions or observations..." /></label>
        <div className="growth-full-field growth-form-actions"><span>Measurements are stored in kilograms.</span><button type="submit">Save measurement <Scale size={15} /></button></div>
      </form>
    </section>}

    <section className="module-panel">
      <div className="panel-title"><div><h2>Weight trends</h2><p>Up to 12 animals with the most measurement records; each line shows the latest eight readings.</p></div><span className="panel-icon"><TrendingUp size={18} /></span></div>
      {!series.length ? <div className="empty-state"><TrendingUp size={24} /><b>No growth measurements yet</b><span>Record weights over time to build individual growth trends.</span></div> : <div className="growth-series-list">{series.map((item) => <article className="growth-series" key={item.animalId}><div className="growth-series-label"><b>{item.label}</b><small>{item.count} measurement{item.count === 1 ? "" : "s"}</small></div><svg viewBox="0 0 120 32" role="img" aria-label={"Weight trend for " + item.label}><polyline points={item.points} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg><div className="growth-series-value"><b>{item.latest.toFixed(1)} kg</b><small>{item.change >= 0 ? "+" : ""}{item.change.toFixed(1)} kg across displayed period</small></div></article>)}</div>}
    </section>

    <section className="module-panel">
      <div className="panel-title"><div><h2>Measurement history</h2><p>Latest 500 measurements across the organisation.</p></div><span className="panel-icon"><Activity size={18} /></span></div>
      {!records?.length ? <div className="empty-state"><Scale size={24} /><b>No measurements recorded</b><span>Use the form above to add the first weight record.</span></div> : <div className="table-scroll"><table className="animal-table"><thead><tr><th>Date</th><th>Animal</th><th>Weight</th><th>Body condition</th><th>Notes</th></tr></thead><tbody>{records.map((record) => <tr key={record.id}><td>{formatter.format(new Date(record.measured_at + "T00:00:00"))}</td><td><Link href={"/livestock/" + record.animal_id} className="animal-record-link">{animalNames.get(record.animal_id) ?? "Animal record"}</Link></td><td><b>{Number(record.weight_kg).toFixed(2)} kg</b></td><td>{record.body_condition_score ?? "—"}</td><td>{record.notes ?? "—"}</td></tr>)}</tbody></table></div>}
    </section>
    <div className="livestock-footnote"><Activity size={15} /> Weight history is append-only and tenant-scoped. Historical records remain visible if an animal becomes inactive.</div>
  </main>;
}
