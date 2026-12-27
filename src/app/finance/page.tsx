import Link from "next/link";
import { ArrowLeft, ArrowDownRight, ArrowUpRight, Coins, ReceiptText, Scale } from "lucide-react";
import { getWorkspaceContext } from "@/lib/workspace";
import { recordFinanceEntry } from "./actions";

const errors: Record<string, string> = {
  invalid: "Check the farm, category, description, amount and transaction date.",
  permission: "Your role does not have permission to record financial entries.",
  farm: "Choose an active farm in this organisation.",
  save: "The financial entry could not be saved. Check database permissions.",
};

export default async function FinancePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; created?: string }>;
}) {
  const { error, created } = await searchParams;
  const workspace = await getWorkspaceContext();
  if (!workspace) {
    return <main className="module-page"><Link href="/" className="back-link"><ArrowLeft size={16} /> Back to overview</Link><section className="module-panel"><h1>Farm finance</h1><p>Connect Supabase to record farm income and expenses.</p></section></main>;
  }

  const [{ data: entries, error: entriesError }, { data: monthly, error: monthlyError }, { data: annual, error: annualError }] = await Promise.all([
    workspace.supabase.from("finance_entries").select("id, farm_id, entry_type, category, description, amount, currency_code, occurred_on, reference").eq("organization_id", workspace.organization.id).order("occurred_on", { ascending: false }).limit(500),
    workspace.supabase.from("finance_monthly_summary").select("month_start, currency_code, income_total, expense_total, net_total, entry_count").eq("organization_id", workspace.organization.id).order("month_start", { ascending: false }).limit(12),
    workspace.supabase.from("finance_annual_summary").select("report_year, currency_code, income_total, expense_total, net_total, entry_count").eq("organization_id", workspace.organization.id).order("report_year", { ascending: false }).limit(10),
  ]);

  const farmNames = new Map(workspace.farms.map((farm) => [farm.id, farm.name]));
  const currency = workspace.organization.currency_code;
  const money = (value: number | string) => new Intl.NumberFormat("en-BW", { style: "currency", currency }).format(Number(value));
  const dateFormatter = new Intl.DateTimeFormat("en-BW", { dateStyle: "medium", timeZone: "Africa/Gaborone" });
  const monthFormatter = new Intl.DateTimeFormat("en-BW", { month: "long", year: "numeric", timeZone: "Africa/Gaborone" });
  const totalIncome = (annual ?? []).reduce((sum, row) => sum + Number(row.income_total), 0);
  const totalExpense = (annual ?? []).reduce((sum, row) => sum + Number(row.expense_total), 0);
  const canRecord = ["owner", "admin", "farm_manager", "finance"].includes(workspace.membership.role);

  return <main className="module-page finance-page">
    <Link href="/" className="back-link"><ArrowLeft size={16} /> Back to overview</Link>
    <div className="livestock-heading"><div><div className="eyebrow">BOTS AGRIC OS / {workspace.organization.name.toUpperCase()}</div><h1>Farm finance</h1><p>Income, operating costs and farm-level financial history.</p></div><span className="build-status">LIVE DATABASE</span></div>
    {created && <div className="success-banner" role="status">Financial entry recorded in the append-only ledger.</div>}
    {error && <div className="auth-error" role="alert">{errors[error] ?? "An error occurred."}</div>}
    {entriesError && <div className="auth-error" role="alert">Financial entries could not be loaded. Check database access policies.</div>}
    {(monthlyError || annualError) && <div className="auth-error" role="alert">Financial summaries could not be loaded. Apply the latest database migration.</div>}

    <div className="livestock-stats">
      <article><span>Income (summarised years)</span><strong>{money(totalIncome)}</strong><small>From annual ledger summaries</small></article>
      <article><span>Expenses (summarised years)</span><strong>{money(totalExpense)}</strong><small>From annual ledger summaries</small></article>
      <article><span>Net position</span><strong>{money(totalIncome - totalExpense)}</strong><small>Income minus expenses</small></article>
    </div>

    {canRecord && <section className="module-panel">
      <div className="panel-title"><div><h2>Record transaction</h2><p>Financial entries are append-only. Corrections should be recorded as reversing or adjusting entries.</p></div><span className="panel-icon"><ReceiptText size={18} /></span></div>
      <form action={recordFinanceEntry} className="finance-form">
        <label>Farm *<select name="farmId" required defaultValue={workspace.farms[0]?.id ?? ""}>{workspace.farms.map((farm) => <option key={farm.id} value={farm.id}>{farm.name}</option>)}</select></label>
        <label>Transaction type *<select name="entryType" defaultValue="expense"><option value="expense">Expense</option><option value="income">Income</option></select></label>
        <label>Category *<input name="category" required maxLength={80} placeholder="Feed, medicine, labour, sales..." /></label>
        <label>Description *<input name="description" required maxLength={240} placeholder="What was paid or received?" /></label>
        <label>Amount ({currency}) *<input name="amount" type="number" min="0.01" step="0.01" required inputMode="decimal" /></label>
        <label>Transaction date *<input name="occurredOn" type="date" required /></label>
        <label className="finance-full-field">Reference<input name="reference" maxLength={120} placeholder="Receipt, invoice or bank reference" /></label>
        <div className="finance-full-field finance-form-actions"><span>Currency is set by the organisation: {currency}.</span><button type="submit">Save transaction <Coins size={15} /></button></div>
      </form>
    </section>}

    <section className="module-panel">
      <div className="panel-title"><div><h2>Monthly performance</h2><p>Full-ledger monthly totals, grouped by transaction month.</p></div><span className="panel-icon"><Scale size={18} /></span></div>
      {!monthly?.length ? <div className="empty-state"><Scale size={24} /><b>No monthly activity yet</b><span>Income and expenses will be summarised after the first transaction.</span></div> : <div className="table-scroll"><table className="animal-table"><thead><tr><th>Month</th><th>Income</th><th>Expenses</th><th>Net</th><th>Entries</th></tr></thead><tbody>{monthly.map((row) => <tr key={row.month_start}><td><b>{monthFormatter.format(new Date(row.month_start + "T00:00:00"))}</b></td><td className="finance-income">{money(row.income_total)}</td><td className="finance-expense">{money(row.expense_total)}</td><td><b>{money(row.net_total)}</b></td><td>{row.entry_count}</td></tr>)}</tbody></table></div>}
    </section>

    <section className="module-panel">
      <div className="panel-title"><div><h2>Annual performance</h2><p>Full-ledger yearly income, expenses and net position.</p></div><span className="panel-icon"><Coins size={18} /></span></div>
      {!annual?.length ? <div className="empty-state"><Coins size={24} /><b>No annual activity yet</b><span>Annual totals will appear when transactions are recorded.</span></div> : <div className="finance-year-list">{annual.map((row) => <article className="finance-year" key={row.report_year}><div><b>{row.report_year}</b><small>{row.entry_count} entries</small></div><div><small>Income</small><b className="finance-income">{money(row.income_total)}</b></div><div><small>Expenses</small><b className="finance-expense">{money(row.expense_total)}</b></div><div><small>Net</small><b>{money(row.net_total)}</b></div></article>)}</div>}
    </section>

    <section className="module-panel">
      <div className="panel-title"><div><h2>Recent transactions</h2><p>Latest 500 ledger entries.</p></div><span className="panel-icon"><ReceiptText size={18} /></span></div>
      {!entries?.length ? <div className="empty-state"><ReceiptText size={24} /><b>No financial entries yet</b><span>Record the first income or expense above.</span></div> : <div className="table-scroll"><table className="animal-table"><thead><tr><th>Date</th><th>Farm</th><th>Category / description</th><th>Type</th><th>Amount</th></tr></thead><tbody>{entries.map((entry) => <tr key={entry.id}><td>{dateFormatter.format(new Date(entry.occurred_on + "T00:00:00"))}</td><td>{farmNames.get(entry.farm_id) ?? "Farm"}</td><td><b>{entry.category}</b><small>{entry.description}{entry.reference ? " · " + entry.reference : ""}</small></td><td>{entry.entry_type === "income" ? <span className="finance-income"><ArrowUpRight size={13} /> Income</span> : <span className="finance-expense"><ArrowDownRight size={13} /> Expense</span>}</td><td><b>{money(entry.amount)}</b></td></tr>)}</tbody></table></div>}
    </section>
    <div className="livestock-footnote"><Coins size={15} /> Financial records are append-only and organisation-scoped. Summaries are calculated from the complete ledger, not only the latest transaction list.</div>
  </main>;
}
