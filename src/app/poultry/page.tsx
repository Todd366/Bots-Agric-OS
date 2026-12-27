import Link from "next/link";
import { ArrowLeft, Bird, CalendarDays, ClipboardPlus, Egg, Scale } from "lucide-react";
import { getWorkspaceContext } from "@/lib/workspace";
import { recordPoultryEvent, registerPoultryBatch } from "./actions";

const errors: Record<string, string> = {
  invalid: "Check the batch, event, date and quantity fields.",
  permission: "Your role does not have permission for this poultry operation.",
  farm: "Choose an active farm in this organisation.",
  duplicate: "That batch code already exists in this organisation.",
  save: "The poultry batch could not be saved.",
  event: "The poultry event was rejected. Check the remaining live bird count and event details.",
};
const eventLabels: Record<string, string> = {
  mortality: "Mortality",
  vaccination: "Vaccination",
  treatment: "Treatment",
  feed: "Feed",
  weight_sample: "Weight sample",
  transfer_out: "Transfer out",
  transfer_in: "Transfer in",
  slaughter: "Slaughter",
  note: "General note",
};
const typeLabels: Record<string, string> = { broiler: "Broiler", layer: "Layer", breeder: "Breeder", other: "Other" };

export default async function PoultryPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; created?: string; event?: string }>;
}) {
  const { error, created, event } = await searchParams;
  const workspace = await getWorkspaceContext();
  if (!workspace) {
    return <main className="module-page"><Link href="/" className="back-link"><ArrowLeft size={16} /> Back to overview</Link><section className="module-panel"><h1>Poultry lifecycle</h1><p>Connect Supabase to track poultry batches.</p></section></main>;
  }

  const [{ data: batches, error: batchError }, { data: events, error: eventError }] = await Promise.all([
    workspace.supabase.from("poultry_batch_summary").select("id, farm_id, batch_code, production_type, breed, placed_on, initial_count, current_status, live_count, mortality_count, slaughter_count, feed_cost_total, age_days").eq("organization_id", workspace.organization.id).order("placed_on", { ascending: false }).limit(500),
    workspace.supabase.from("poultry_batch_event_timeline").select("id, batch_id, batch_code, event_type, event_date, day_number, quantity, cost, average_weight_kg, medicine, dosage, notes").eq("organization_id", workspace.organization.id).order("event_date", { ascending: false }).limit(500),
  ]);

  const farmNames = new Map(workspace.farms.map((farm) => [farm.id, farm.name]));
  const batchNames = new Map((batches ?? []).map((batch) => [batch.id, batch.batch_code]));
  const activeBatches = (batches ?? []).filter((batch) => batch.current_status === "active");
  const liveBirds = (batches ?? []).reduce((sum, batch) => sum + Number(batch.live_count), 0);
  const mortality = (batches ?? []).reduce((sum, batch) => sum + Number(batch.mortality_count), 0);
  const formatter = new Intl.DateTimeFormat("en-BW", { dateStyle: "medium", timeZone: "Africa/Gaborone" });
  const money = (value: number | string) => new Intl.NumberFormat("en-BW", { style: "currency", currency: workspace.organization.currency_code }).format(Number(value));
  const canRegister = ["owner", "admin", "farm_manager"].includes(workspace.membership.role);
  const canRecord = ["owner", "admin", "farm_manager", "worker"].includes(workspace.membership.role);

  return <main className="module-page poultry-page">
    <Link href="/" className="back-link"><ArrowLeft size={16} /> Back to overview</Link>
    <div className="livestock-heading"><div><div className="eyebrow">BOTS AGRIC OS / {workspace.organization.name.toUpperCase()}</div><h1>Poultry lifecycle</h1><p>Track every flock from placement day 1 through mortality, production and slaughter.</p></div><span className="build-status">BATCH TRACKING</span></div>
    {created && <div className="success-banner" role="status">Poultry batch registered. Day 1 is anchored to its placement date.</div>}
    {event && <div className="success-banner" role="status">Poultry lifecycle event recorded and live bird count recalculated.</div>}
    {error && <div className="auth-error" role="alert">{errors[error] ?? "An error occurred."}</div>}
    {(batchError || eventError) && <div className="auth-error" role="alert">Poultry records could not be loaded. Apply the poultry database migration and verify access policies.</div>}

    <div className="livestock-stats">
      <article><span>Live birds</span><strong>{liveBirds.toLocaleString("en-BW")}</strong><small>Derived from batch events</small></article>
      <article><span>Active batches</span><strong>{activeBatches.length}</strong><small>Flocks not yet completed</small></article>
      <article><span>Recorded mortality</span><strong>{mortality.toLocaleString("en-BW")}</strong><small>Across all visible batches</small></article>
    </div>

    {canRegister && <section className="module-panel">
      <div className="panel-title"><div><h2>Place a new poultry batch</h2><p>Placement is day 1. Batch codes are unique within the organisation.</p></div><span className="panel-icon"><Egg size={18} /></span></div>
      <form action={registerPoultryBatch} className="poultry-form">
        <label>Farm *<select name="farmId" required defaultValue={workspace.farms[0]?.id ?? ""}>{workspace.farms.map((farm) => <option key={farm.id} value={farm.id}>{farm.name}</option>)}</select></label>
        <label>Batch code *<input name="batchCode" required maxLength={80} placeholder="e.g. BROILER-2027-001" /></label>
        <label>Production type *<select name="productionType" defaultValue="broiler"><option value="broiler">Broiler</option><option value="layer">Layer</option><option value="breeder">Breeder</option><option value="other">Other</option></select></label>
        <label>Breed / strain<input name="breed" maxLength={120} placeholder="e.g. Cobb 500" /></label>
        <label>Placement date / day 1 *<input name="placedOn" type="date" required /></label>
        <label>Initial bird count *<input name="initialCount" type="number" min="1" max="1000000" step="1" required /></label>
        <label>Supplier / hatchery<input name="source" maxLength={160} placeholder="Source of day-old chicks" /></label>
        <label>Cost per bird ({workspace.organization.currency_code})<input name="costPerBird" type="number" min="0" step="0.01" /></label>
        <label className="poultry-full-field">Batch notes<textarea name="notes" rows={3} maxLength={2000} placeholder="Housing, feed programme, vaccination plan or batch details..." /></label>
        <div className="poultry-full-field poultry-form-actions"><span>Initial count is the starting headcount for this batch.</span><button type="submit">Register poultry batch <Bird size={15} /></button></div>
      </form>
    </section>}

    {canRecord && <section className="module-panel">
      <div className="panel-title"><div><h2>Record flock activity</h2><p>Mortality, vaccination, feed, weight sampling, transfer and slaughter events.</p></div><span className="panel-icon"><ClipboardPlus size={18} /></span></div>
      <form action={recordPoultryEvent} className="poultry-form">
        <label>Active batch *<select name="batchId" required defaultValue=""><option value="" disabled>Select batch</option>{activeBatches.map((batch) => <option key={batch.id} value={batch.id}>{batch.batch_code} · {batch.live_count} live birds</option>)}</select></label>
        <label>Event type *<select name="eventType" defaultValue="mortality">{Object.entries(eventLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label>Event date *<input name="eventDate" type="date" required /></label>
        <label>Bird quantity<input name="quantity" type="number" min="0" step="1" defaultValue="0" /></label>
        <label>Event cost ({workspace.organization.currency_code})<input name="cost" type="number" min="0" step="0.01" /></label>
        <label>Average weight (kg)<input name="averageWeightKg" type="number" min="0.01" step="0.01" /></label>
        <label>Medicine / vaccine<input name="medicine" maxLength={160} /></label>
        <label>Dosage<input name="dosage" maxLength={120} /></label>
        <label className="poultry-full-field">Notes<textarea name="notes" rows={3} maxLength={2000} placeholder="Mortality cause, feed phase, batch condition, slaughter details..." /></label>
        <div className="poultry-full-field poultry-form-actions"><span>Mortality, slaughter and transfer quantities cannot exceed the current live count.</span><button type="submit">Record flock event <ClipboardPlus size={15} /></button></div>
      </form>
    </section>}

    <section className="module-panel">
      <div className="panel-title"><div><h2>Flock register</h2><p>Current bird count and production age are calculated from placement and lifecycle events.</p></div><span className="panel-icon"><Bird size={18} /></span></div>
      {!batches?.length ? <div className="empty-state"><Bird size={24} /><b>No poultry batches registered</b><span>Register the first flock to start its day-by-day lifecycle.</span></div> : <div className="table-scroll"><table className="animal-table"><thead><tr><th>Batch / type</th><th>Farm</th><th>Age</th><th>Initial</th><th>Live</th><th>Mortality</th><th>Slaughter</th><th>Status</th></tr></thead><tbody>{batches.map((batch) => <tr key={batch.id}><td><b>{batch.batch_code}</b><small>{typeLabels[batch.production_type] ?? batch.production_type} · {batch.breed ?? "Breed not recorded"}</small></td><td>{farmNames.get(batch.farm_id) ?? "Farm"}</td><td>Day {batch.age_days}</td><td>{batch.initial_count}</td><td><b>{batch.live_count}</b></td><td>{batch.mortality_count}</td><td>{batch.slaughter_count}</td><td><span className={"animal-status " + batch.current_status}>{batch.current_status}</span></td></tr>)}</tbody></table></div>}
    </section>

    <section className="module-panel">
      <div className="panel-title"><div><h2>Flock lifecycle history</h2><p>Every event is dated relative to the batch placement day.</p></div><span className="panel-icon"><CalendarDays size={18} /></span></div>
      {!events?.length ? <div className="empty-state"><CalendarDays size={24} /><b>No flock events recorded</b><span>Vaccinations, feed, weight samples, mortality and slaughter will appear here.</span></div> : <div className="poultry-event-list">{events.map((item) => <article className="poultry-event" key={item.id}><div><b>{item.batch_code}</b><small>{eventLabels[item.event_type] ?? item.event_type}</small></div><div><b>Day {item.day_number}</b><small>{formatter.format(new Date(item.event_date + "T00:00:00"))}</small></div><div><b>{item.quantity ? item.quantity + " birds" : item.average_weight_kg ? Number(item.average_weight_kg).toFixed(2) + " kg" : "—"}</b><small>{item.medicine ?? item.notes ?? "No additional detail"}</small></div></article>)}</div>}
    </section>
    <div className="livestock-footnote"><Bird size={15} /> Live bird count is derived from initial placement, mortality, transfers and slaughter. Event history is append-only; a completed flock remains available for reporting.</div>
  </main>;
}
