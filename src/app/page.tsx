import Link from "next/link";
import { getWorkspaceContext } from "@/lib/workspace";
import { signOut } from "./login/actions";
import { switchWorkspace } from "./workspace/actions";
import {
  Activity, ArrowRight, ArrowUpRight, Beef, Bird, CalendarDays,
  ClipboardList, Coins, Egg, FileClock, HeartPulse, Leaf, Scale, ShieldCheck, Sprout,
  Users, UserCircle, Wheat,
} from "lucide-react";

const modules = [
  { name: "Livestock", detail: "Animal register, profiles and lifecycle events", href: "/livestock", icon: Beef, tone: "green" },
  { name: "Animal health", detail: "Treatments, vaccinations and due schedules", href: "/health", icon: HeartPulse, tone: "rose" },
  { name: "Breeding", detail: "Mating, pregnancy checks and offspring", href: "/breeding", icon: Egg, tone: "amber" },
  { name: "Poultry", detail: "Flock placement, health, growth and slaughter", href: "/poultry", icon: Bird, tone: "green" },
  { name: "Growth & weights", detail: "Monthly weights and performance trends", href: "/growth", icon: Scale, tone: "blue" },
  { name: "Farm finance", detail: "Income, expenses and cost tracking", href: "/finance", icon: Coins, tone: "violet" },
  { name: "Tasks", detail: "Farm jobs and reminders", href: "/tasks", icon: CalendarDays, tone: "amber" },
  { name: "Inventory", detail: "Feed, medicine and supplies", href: "/inventory", icon: Wheat, tone: "green" },
  { name: "Reports", detail: "Operational and financial reporting", href: "/reports", icon: ClipboardList, tone: "slate" },
];



export default async function HomePage() {
  const workspace = await getWorkspaceContext();
  let liveMetrics: { activeAnimals: number; animals: number; healthDue: number; breeding: number; monthlyExpenses: number | null } | null = null;
  if (workspace) {
    const localDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Gaborone", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    const monthStart = localDate.slice(0, 7) + "-01";
    const canViewFinance = ["owner", "admin", "farm_manager", "finance"].includes(workspace.membership.role);
    const [{ count: animals }, { count: activeAnimals }, { count: healthDue }, { count: breeding }, { data: monthlyFinance }] = await Promise.all([
      workspace.supabase.from("animals").select("id", { count: "exact", head: true }).eq("organization_id", workspace.organization.id),
      workspace.supabase.from("animals").select("id", { count: "exact", head: true }).eq("organization_id", workspace.organization.id).eq("status", "active"),
      workspace.supabase.from("health_records").select("id", { count: "exact", head: true }).eq("organization_id", workspace.organization.id).lte("next_due_at", new Date().toISOString()),
      workspace.supabase.from("breeding_records").select("id", { count: "exact", head: true }).eq("organization_id", workspace.organization.id),
      canViewFinance
        ? workspace.supabase.from("finance_monthly_summary").select("expense_total").eq("organization_id", workspace.organization.id).eq("month_start", monthStart).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);
    liveMetrics = { animals: animals ?? 0, activeAnimals: activeAnimals ?? 0, healthDue: healthDue ?? 0, breeding: breeding ?? 0, monthlyExpenses: canViewFinance ? Number(monthlyFinance?.expense_total ?? 0) : null };
  }
  const metrics = [
    { label: "Active animals", value: liveMetrics ? liveMetrics.activeAnimals.toLocaleString("en-BW") : "—", note: liveMetrics ? liveMetrics.animals + " total registered" : "Register not connected", icon: Beef },
    { label: "Health actions due", value: liveMetrics ? liveMetrics.healthDue.toLocaleString("en-BW") : "—", note: liveMetrics ? "Due or overdue records" : "Schedules not connected", icon: HeartPulse },
    { label: "Breeding records", value: liveMetrics ? liveMetrics.breeding.toLocaleString("en-BW") : "—", note: liveMetrics ? "Recorded breeding events" : "No records loaded", icon: Sprout },
    { label: "Monthly expenses", value: liveMetrics?.monthlyExpenses !== null && liveMetrics ? new Intl.NumberFormat("en-BW", { style: "currency", currency: workspace?.organization.currency_code ?? "BWP", maximumFractionDigits: 0 }).format(liveMetrics.monthlyExpenses) : liveMetrics ? "Restricted" : "—", note: liveMetrics?.monthlyExpenses !== null && liveMetrics ? "Expenses recorded this month" : liveMetrics ? "Requires finance role" : "Ledger not connected", icon: Coins },
  ];

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <Link href="/" className="brand">
          <span className="brand-mark"><Wheat size={23} /></span>
          <span><strong>Badeti Farms</strong><small>FARM OPERATIONS</small></span>
        </Link>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="side-nav">
          <Link className="nav-item active" href="/"><Activity size={17} /> Overview</Link>
          {modules.map((m) => <Link className="nav-item" href={m.href} key={m.href}><m.icon size={17} /> {m.name}</Link>)}
          <div className="nav-divider" />
          <Link className="nav-item" href="/team"><Users size={17} /> Team & access</Link>
          {workspace && <Link className="nav-item" href="/account"><UserCircle size={17} /> My account</Link>}
          {workspace && ["owner", "admin"].includes(workspace.membership.role) && <Link className="nav-item" href="/audit"><FileClock size={17} /> Audit history</Link>}
          <Link className="nav-item" href="/settings"><ShieldCheck size={17} /> Settings</Link>
        </nav>
        <div className="sidebar-bottom">
          <div className="secure-note"><ShieldCheck size={17} /><span><b>Data protection</b><small>Organisation-scoped access</small></span></div>
          <span className="version">FOUNDATION BUILD · 0.1.0</span>
        </div>
      </aside>

      <section className="main-area">
        <header className="topbar">
          <div className="breadcrumb">Workspace <span>/</span> <b>Overview</b></div>
          <div className="topbar-right"><span className="status-dot" /> {workspace ? <span className="connection-label">{workspace.organization.name}</span> : <span className="connection-label">Setup mode</span>} {workspace && workspace.organizations.length > 1 && <form action={switchWorkspace} className="workspace-switcher"><select name="organizationId" defaultValue={workspace.organization.id} aria-label="Select organisation">{workspace.organizations.map((org) => <option key={org.id} value={org.id}>{org.name}</option>)}</select><button type="submit">Switch</button></form>} {workspace && <form action={signOut}><button className="signout-button" type="submit">Sign out</button></form>}<div className="avatar">BF</div></div>
        </header>

        <div className="page-content">
          <div className="welcome-row">
            <div>
              <div className="eyebrow"><Leaf size={14} /> BOTSWANA AGRICULTURE OPERATIONS</div>
              <h1>Farm overview</h1>
              <p className="muted">A single operating picture for livestock, people, health and farm performance.</p>
            </div>
            <div className="date-chip"><CalendarDays size={16} /> {new Intl.DateTimeFormat("en-BW", { dateStyle: "medium" }).format(new Date())}</div>
          </div>

          <div className="setup-banner">
            <div className="setup-icon"><ShieldCheck size={20} /></div>
            <div><strong>{workspace ? workspace.organization.name : "Workspace foundation is ready for configuration"}</strong><p>{workspace ? "Live indicators are calculated from records stored in this organisation." : "Connect a Supabase project and complete organisation setup before entering live farm records. No demo figures are presented as real farm data."}</p></div>
            <div className="banner-actions"><Link href={workspace ? "/livestock" : "/setup"} className="banner-link">{workspace ? "Open register" : "Configure"} <ArrowRight size={15} /></Link>{!workspace && <Link href="/account" className="banner-link">My account <ArrowRight size={15} /></Link>}</div>
          </div>

          <div className="section-heading"><div><h2>Farm indicators</h2><p>Live values will appear after your farm register is connected.</p></div><span className="period-label">CURRENT PERIOD</span></div>
          <div className="metric-grid">
            {metrics.map((metric) => <article className="metric-card" key={metric.label}><div className="metric-top"><span>{metric.label}</span><span className="metric-icon"><metric.icon size={18} /></span></div><div className="metric-value">{metric.value}</div><div className="metric-note">{metric.note}</div></article>)}
          </div>

          <div className="section-heading modules-heading"><div><h2>Management modules</h2><p>Choose an area to manage or review.</p></div><span className="module-count">09 MODULES</span></div>
          <div className="module-grid">
            {modules.map((module) => <Link href={module.href} className="module-card" key={module.href}><span className={"module-icon " + module.tone}><module.icon size={20} /></span><span className="module-copy"><b>{module.name}</b><small>{module.detail}</small></span><ArrowUpRight className="module-arrow" size={17} /></Link>)}
          </div>
          <footer className="page-footer"><span>Badeti Farms</span><span>Built for accountable farm operations in Botswana.</span></footer>
        </div>
      </section>
    </main>
  );
}