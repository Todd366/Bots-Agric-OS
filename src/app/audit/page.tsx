import Link from "next/link";
import { ArrowLeft, FileClock, ShieldCheck } from "lucide-react";
import { getWorkspaceContext } from "@/lib/workspace";

export default async function AuditPage() {
  const workspace = await getWorkspaceContext();
  if (!workspace) {
    return <main className="module-page"><Link href="/" className="back-link"><ArrowLeft size={16} /> Back to overview</Link><section className="module-panel"><h1>Audit history</h1><p>Connect Supabase to review organisation activity.</p></section></main>;
  }
  if (!["owner", "admin"].includes(workspace.membership.role)) {
    return <main className="module-page"><Link href="/" className="back-link"><ArrowLeft size={16} /> Back to overview</Link><section className="module-panel"><h1>Audit history</h1><p>Your organisation role does not have access to the audit ledger.</p></section></main>;
  }

  const { data: logs, error } = await workspace.supabase
    .from("audit_logs")
    .select("id, actor_id, action, table_name, record_id, before_data, after_data, created_at")
    .eq("organization_id", workspace.organization.id)
    .order("created_at", { ascending: false })
    .limit(500);

  const actorIds = [...new Set((logs ?? []).map((log) => log.actor_id).filter((id): id is string => Boolean(id)))];
  const { data: profiles } = actorIds.length
    ? await workspace.supabase.from("profiles").select("id, email, display_name").in("id", actorIds)
    : { data: [], error: null };
  const profileMap = new Map((profiles ?? []).map((profile) => [profile.id, profile]));
  const formatter = new Intl.DateTimeFormat("en-BW", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Gaborone" });

  return <main className="module-page audit-page">
    <Link href="/" className="back-link"><ArrowLeft size={16} /> Back to overview</Link>
    <div className="livestock-heading"><div><div className="eyebrow">BOTS AGRIC OS / {workspace.organization.name.toUpperCase()}</div><h1>Audit history</h1><p>Recorded changes to organisation data and access settings.</p></div><span className="build-status">APPEND-ONLY</span></div>
    {error && <div className="auth-error" role="alert">Audit records could not be loaded. Check the audit read policy.</div>}
    <div className="livestock-stats">
      <article><span>Audit events</span><strong>{logs?.length ?? 0}</strong><small>Latest 500 records</small></article>
      <article><span>Tables represented</span><strong>{new Set((logs ?? []).map((log) => log.table_name)).size}</strong><small>Tracked data areas</small></article>
      <article><span>Access role</span><strong>{workspace.membership.role === "owner" ? "Owner" : "Administrator"}</strong><small>Audit visibility enabled</small></article>
    </div>
    <section className="module-panel">
      <div className="panel-title"><div><h2>Recent activity</h2><p>Database-triggered before/after snapshots; entries cannot be edited or deleted by application users.</p></div><span className="panel-icon"><FileClock size={18} /></span></div>
      {!logs?.length ? <div className="empty-state"><FileClock size={24} /><b>No audit events yet</b><span>Organisation changes will be recorded here.</span></div> : <div className="audit-event-list">{logs.map((log) => {
        const actor = log.actor_id ? profileMap.get(log.actor_id) : null;
        return <article className="audit-event" key={log.id}>
          <div className="audit-event-heading"><div><span className={"audit-action " + log.action.toLowerCase()}>{log.action}</span><b>{log.table_name.replaceAll("_", " ")}</b></div><time>{formatter.format(new Date(log.created_at))}</time></div>
          <div className="audit-event-meta"><span>{actor?.display_name ?? actor?.email ?? "System / unavailable actor"}</span><code>{log.record_id ?? "No record ID"}</code></div>
          {(log.before_data || log.after_data) && <details className="audit-event-details"><summary>View recorded data</summary><div className="audit-snapshots">{log.before_data && <div><b>Before</b><pre>{JSON.stringify(log.before_data, null, 2)}</pre></div>}{log.after_data && <div><b>After</b><pre>{JSON.stringify(log.after_data, null, 2)}</pre></div>}</div></details>}
        </article>;
      })}</div>}
    </section>
    <div className="livestock-footnote"><ShieldCheck size={15} /> The audit ledger is append-only. It records database changes but does not replace off-site backups or formal compliance records.</div>
  </main>;
}
