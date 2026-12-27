import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Construction } from "lucide-react";
import { getWorkspaceContext } from "@/lib/workspace";

const pages: Record<string, { title: string; description: string; capabilities: string[] }> = {
  livestock: { title: "Livestock register", description: "Maintain a traceable record for every animal across farms and production groups.", capabilities: ["Unique animal identity and profile", "Breed, sex, birth and acquisition details", "Photos and supporting documents", "Lifecycle events: birth, purchase, transfer, sale, death and slaughter", "Full individual history and current headcount"] },
  health: { title: "Animal health", description: "Track preventative care, treatments and veterinary activity for each animal.", capabilities: ["Vaccination and treatment schedules", "Upcoming, due and overdue actions", "Medicine, dosage, administrator and date", "Individual health history", "Health activity summaries"] },
  breeding: { title: "Breeding & reproduction", description: "Connect breeding events, parentage and offspring into a verifiable lineage.", capabilities: ["Mating and breeding records", "Pregnancy checks and expected dates", "Birth outcomes and offspring links", "Poultry lifecycle tracking", "Breeding outcome and success reporting"] },
  growth: { title: "Growth & weights", description: "Record periodic measurements and follow individual and group performance.", capabilities: ["Monthly animal weights", "Weight history by animal", "Growth charts and comparisons", "Production group tracking"] },
  finance: { title: "Farm finance", description: "Record income and expenditure with links to the relevant farm activity.", capabilities: ["Income and expense entries", "Medicine and feed costs", "Supplier and category tracking", "Monthly and annual summaries", "Profit and loss reporting"] },
  reports: { title: "Reports & exports", description: "Turn operational records into traceable reports for management.", capabilities: ["Livestock inventory reports", "Health and vaccination reports", "Breeding and growth reports", "Financial summaries", "Excel and PDF export"] },
  team: { title: "Team & access", description: "Manage named users, farm memberships and permission levels.", capabilities: ["Individual user accounts", "Organisation and farm membership", "Role-based permissions", "Employee invitation and deactivation", "Audited role changes"] },
  settings: { title: "Workspace settings", description: "Configure the organisation, farms, security and system preferences.", capabilities: ["Organisation profile and farms", "Farm-specific settings", "Notification preferences", "Security and data governance", "Backup and recovery configuration"] },
};

export default async function ModulePage({ params }: { params: Promise<{ module: string }> }) {
  const { module } = await params;
  await getWorkspaceContext();
  const page = pages[module];
  if (!page) notFound();

  return <main className="module-page"><Link href="/" className="back-link"><ArrowLeft size={16} /> Back to overview</Link><div className="module-page-heading"><span className="module-page-icon"><Construction size={22} /></span><div><div className="eyebrow">BOTS AGRIC OS / WORKSPACE</div><h1>{page.title}</h1><p>{page.description}</p></div></div><section className="module-panel"><div className="panel-title"><div><h2>Module scope</h2><p>Capabilities planned for this workspace.</p></div><span className="build-status">FOUNDATION</span></div><ul className="capability-list">{page.capabilities.map((item) => <li key={item}><span className="check-mark">✓</span>{item}</li>)}</ul><div className="module-notice"><b>Implementation status</b><p>This module is mapped in the application. Its database-backed workflows are being built in stages; do not enter operational records until the connected environment is configured and tested.</p></div></section></main>;
}