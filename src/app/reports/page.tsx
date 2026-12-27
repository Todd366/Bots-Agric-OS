import Link from "next/link";
import { ArrowLeft, Download, FileSpreadsheet, FileText, ShieldCheck } from "lucide-react";
import { getWorkspaceContext } from "@/lib/workspace";

const datasets = [
  { id: "animals", title: "Livestock register", description: "Animal identities, status, acquisition details and farm references.", dateField: "Acquired date" },
  { id: "animal-events", title: "Animal history & lifecycle", description: "Birth, purchase, sale, transfer, death, slaughter and other recorded lifecycle events.", dateField: "Event date" },
  { id: "health", title: "Health & vaccination", description: "Treatments, medicines, administration dates and scheduled follow-ups.", dateField: "Administration date" },
  { id: "breeding", title: "Breeding records", description: "Parent references, breeding dates, expected dates and outcomes.", dateField: "Breeding date" },
  { id: "poultry-batches", title: "Poultry batch summary", description: "Placement date, live bird count, mortality, slaughter and batch age.", dateField: "Placement date" },
  { id: "poultry-events", title: "Poultry lifecycle events", description: "Day-by-day vaccination, feed, weight, mortality and slaughter events.", dateField: "Event date" },
  { id: "growth", title: "Growth & weights", description: "Individual measurements and body condition records.", dateField: "Measurement date" },
  { id: "finance", title: "Financial ledger", description: "Income and expenses. Visible only to authorised finance roles.", dateField: "Transaction date" },
];

export default async function ReportsPage() {
  const workspace = await getWorkspaceContext();
  if (!workspace) {
    return <main className="module-page"><Link href="/" className="back-link"><ArrowLeft size={16} /> Back to overview</Link><section className="module-panel"><h1>Reports & exports</h1><p>Connect Supabase to export organisation records.</p></section></main>;
  }
  const { data: farms, error: farmsError } = await workspace.supabase
    .from("farms").select("id, name").eq("organization_id", workspace.organization.id)
    .eq("is_active", true).order("name");
  if (farmsError) throw new Error("Could not load farms for report filters.");

  const canExportFinance = ["owner", "admin", "farm_manager", "finance"].includes(workspace.membership.role);
  const available = datasets.filter((item) => item.id !== "finance" || canExportFinance);

  return <main className="module-page reports-page">
    <Link href="/" className="back-link"><ArrowLeft size={16} /> Back to overview</Link>
    <div className="livestock-heading"><div><div className="eyebrow">BOTS AGRIC OS / {workspace.organization.name.toUpperCase()}</div><h1>Reports & exports</h1><p>Download organisation records, optionally narrowed to a reporting period.</p></div><span className="build-status">3 EXPORT FORMATS</span></div>
    <section className="module-panel">
      <div className="panel-title"><div><h2>Available data exports</h2><p>Each export is scoped to the active organisation and respects database access policies.</p></div><span className="panel-icon"><FileSpreadsheet size={18} /></span></div>
      <div className="report-export-list">{available.map((item) => <article className="report-export" key={item.id}><span className="report-export-icon"><FileText size={19} /></span><div><b>{item.title}</b><small>{item.description}</small><small>Date range applies to: {item.dateField}.</small></div><form action={"/api/exports/" + item.id} method="get" className="report-filter-form">
          <label>Farm<select name="farm" defaultValue=""><option value="">All farms</option>{(farms ?? []).map((farm) => <option value={farm.id} key={farm.id}>{farm.name}</option>)}</select></label>
          <label>From<input type="date" name="from" /></label>
          <label>To<input type="date" name="to" /></label>
          <label>Format<select name="format" defaultValue="xlsx"><option value="xlsx">Excel</option><option value="csv">CSV</option><option value="pdf">PDF</option></select></label>
          <button type="submit" className="report-download"><Download size={14} /> Download</button>
        </form></article>)}</div>
    </section>
    <section className="module-panel report-limit-panel">
      <div className="panel-title"><div><h2>Export controls</h2><p>Data handling and current export limits.</p></div><span className="panel-icon"><ShieldCheck size={18} /></span></div>
      <ul className="capability-list"><li><span className="check-mark">✓</span>Organisation-level row access is enforced by Supabase RLS.</li><li><span className="check-mark">✓</span>Financial exports are restricted to owner, admin, farm manager and finance roles.</li><li><span className="check-mark">✓</span>CSV cells are escaped to reduce spreadsheet formula-injection risk.</li><li><span className="check-mark">✓</span>Exports are limited to 10,000 rows per dataset per download. Animal history exports preserve recorded lifecycle events separately from the current animal register.</li></ul>
      <div className="module-notice"><b>Report format notes</b><p>PDFs are landscape summaries designed for printing. Excel and CSV retain complete field values. Multi-sheet financial statements, chart packs and client-specific templates remain future work.</p></div>
    </section>
  </main>;
}
