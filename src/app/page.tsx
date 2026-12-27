import Link from "next/link";
import {
  Activity, ArrowDownRight, ArrowRight, ArrowUpRight, Beef, CalendarDays,
  ClipboardList, Coins, Egg, HeartPulse, Leaf, Scale, ShieldCheck, Sprout,
  TrendingUp, Users, Wheat,
} from "lucide-react";

const modules = [
  { name: "Livestock", detail: "Animal register, profiles and lifecycle events", href: "/livestock", icon: Beef, tone: "green" },
  { name: "Animal health", detail: "Treatments, vaccinations and due schedules", href: "/health", icon: HeartPulse, tone: "rose" },
  { name: "Breeding", detail: "Mating, pregnancy checks and offspring", href: "/breeding", icon: Egg, tone: "amber" },
  { name: "Growth & weights", detail: "Monthly weights and performance trends", href: "/growth", icon: Scale, tone: "blue" },
  { name: "Farm finance", detail: "Income, expenses and cost tracking", href: "/finance", icon: Coins, tone: "violet" },
  { name: "Reports", detail: "Operational and financial reporting", href: "/reports", icon: ClipboardList, tone: "slate" },
];

const metrics = [
  { label: "Active animals", value: "—", note: "Register not connected", icon: Beef },
  { label: "Health actions due", value: "—", note: "Schedules not connected", icon: HeartPulse },
  { label: "Breeding records", value: "—", note: "No records loaded", icon: Sprout },
  { label: "Monthly expenses", value: "—", note: "Ledger not connected", icon: Coins },
];

export default function HomePage() {
  return (
    <main className="app-shell">
      <aside className="sidebar">
        <Link href="/" className="brand">
          <span className="brand-mark"><Wheat size={23} /></span>
          <span><strong>Bots Agric OS</strong><small>FARM OPERATIONS</small></span>
        </Link>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="side-nav">
          <Link className="nav-item active" href="/"><Activity size={17} /> Overview</Link>
          {modules.map((m) => <Link className="nav-item" href={m.href} key={m.href}><m.icon size={17} /> {m.name}</Link>)}
          <div className="nav-divider" />
          <Link className="nav-item" href="/team"><Users size={17} /> Team & access</Link>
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
          <div className="topbar-right"><span className="status-dot" /> <span className="connection-label">Setup mode</span><div className="avatar">BA</div></div>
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
            <div><strong>Workspace foundation is ready for configuration</strong><p>Connect a Supabase project and complete organisation setup before entering live farm records. No demo figures are presented as real farm data.</p></div>
            <Link href="/settings" className="banner-link">Configure <ArrowRight size={15} /></Link>
          </div>

          <div className="section-heading"><div><h2>Farm indicators</h2><p>Live values will appear after your farm register is connected.</p></div><span className="period-label">CURRENT PERIOD</span></div>
          <div className="metric-grid">
            {metrics.map((metric) => <article className="metric-card" key={metric.label}><div className="metric-top"><span>{metric.label}</span><span className="metric-icon"><metric.icon size={18} /></span></div><div className="metric-value">{metric.value}</div><div className="metric-note">{metric.note}</div></article>)}
          </div>

          <div className="section-heading modules-heading"><div><h2>Management modules</h2><p>Choose an area to manage or review.</p></div><span className="module-count">06 MODULES</span></div>
          <div className="module-grid">
            {modules.map((module) => <Link href={module.href} className="module-card" key={module.href}><span className={"module-icon " + module.tone}><module.icon size={20} /></span><span className="module-copy"><b>{module.name}</b><small>{module.detail}</small></span><ArrowUpRight className="module-arrow" size={17} /></Link>)}
          </div>
          <footer className="page-footer"><span>Bots Agric OS</span><span>Built for accountable farm operations in Botswana.</span></footer>
        </div>
      </section>
    </main>
  );
}