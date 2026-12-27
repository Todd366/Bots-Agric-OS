import Link from "next/link";
import { ArrowLeft, ShieldCheck, UserPlus, Users } from "lucide-react";
import { getWorkspaceContext } from "@/lib/workspace";
import { addMember, inviteMember, manageMember, assignMemberFarms } from "./actions";

const errors: Record<string, string> = {
  invalid: "Enter a valid user ID and role.",
  permission: "Only organisation owners and admins can manage memberships.",
  add: "The account could not be added. Confirm that the user exists and is not already a member.",
  manage: "The membership could not be changed. Owner accounts are protected and admins cannot manage other admins.",
  "invalid-invite": "Enter a valid email address, optional display name and role.",
  "invites-not-configured": "Email invitations need the server-only SUPABASE_SECRET_KEY environment variable.",
  "callback-not-configured": "Set NEXT_PUBLIC_SITE_URL to the HTTPS address of this application and allow-list its /auth/callback URL in Supabase Auth settings.",
  invite: "The invitation could not be sent. Check the email address and SMTP configuration. Existing accounts can be added by user ID.",
  "invalid-farm-assignment": "Select valid farms from this organisation.",
  "member-not-found": "The active team member could not be found.",
  "farm-assignment": "Farm access could not be updated. Check the member and farm assignments.",
};
const roles = ["admin", "farm_manager", "veterinarian", "worker", "finance", "viewer"] as const;
const roleLabels: Record<string, string> = {
  owner: "Owner",
  admin: "Administrator",
  farm_manager: "Farm manager",
  veterinarian: "Veterinarian",
  worker: "Worker",
  finance: "Finance",
  viewer: "Viewer",
};

export default async function TeamPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; added?: string; updated?: string; invited?: string; userId?: string; "farms-updated"?: string }>;
}) {
  const { error, added, updated, invited, userId } = await searchParams;\n  const params = await searchParams;
  const workspace = await getWorkspaceContext();
  if (!workspace) {
    return <main className="module-page"><Link href="/" className="back-link"><ArrowLeft size={16} /> Back to overview</Link><section className="module-panel"><h1>Team & access</h1><p>Connect Supabase to manage organisation memberships.</p></section></main>;
  }

  const { data: memberships, error: membershipError } = await workspace.supabase
    .from("memberships")
    .select("user_id, role, is_active, created_at")
    .eq("organization_id", workspace.organization.id)
    .order("created_at", { ascending: true });

  const { data: farmAssignments } = await workspace.supabase\n    .from("farm_memberships")\n    .select("user_id, farm_id, is_active")\n    .eq("organization_id", workspace.organization.id);\n  const assignedByUser = new Map<string, string[]>();\n  for (const assignment of farmAssignments ?? []) {\n    if (!assignment.is_active) continue;\n    const current = assignedByUser.get(assignment.user_id) ?? [];\n    current.push(assignment.farm_id);\n    assignedByUser.set(assignment.user_id, current);\n  }\n  const userIds = (memberships ?? []).map((member) => member.user_id);
  const { data: profiles, error: profileError } = userIds.length
    ? await workspace.supabase.from("profiles").select("id, email, display_name").in("id", userIds)
    : { data: [], error: null };

  const profileMap = new Map((profiles ?? []).map((profile) => [profile.id, profile]));
  const canManage = ["owner", "admin"].includes(workspace.membership.role);
  const formatter = new Intl.DateTimeFormat("en-BW", { dateStyle: "medium", timeZone: "Africa/Gaborone" });
  const activeCount = (memberships ?? []).filter((member) => member.is_active).length;

  return <main className="module-page team-page">
    <Link href="/" className="back-link"><ArrowLeft size={16} /> Back to overview</Link>
    <div className="livestock-heading"><div><div className="eyebrow">BOTS AGRIC OS / {workspace.organization.name.toUpperCase()}</div><h1>Team & access</h1><p>Organisation members, roles and account access.</p></div><span className="build-status">ROLE CONTROL</span></div>
    {added && <div className="success-banner" role="status">Account added to the organisation.</div>}
    {updated && <div className="success-banner" role="status">Membership settings updated and audit history recorded.</div>}
    {invited && <div className="success-banner" role="status">Invitation email sent and organisation membership created. The invited person must accept the email link before signing in.</div>}\n    {params["farms-updated"] && <div className="success-banner" role="status">Farm access assignments saved.</div>}
    {error === "membership-after-invite" && <div className="auth-error" role="alert">The invitation email was sent, but membership assignment did not finish. Add the invited account manually using this user ID: <code>{userId ?? "unavailable"}</code></div>}
    {error && error !== "membership-after-invite" && <div className="auth-error" role="alert">{errors[error] ?? "An error occurred."}</div>}
    {(membershipError || profileError) && <div className="auth-error" role="alert">The team directory could not be fully loaded. Check profile access and membership policies.</div>}

    <div className="livestock-stats">
      <article><span>Team members</span><strong>{memberships?.length ?? 0}</strong><small>Accounts linked to this organisation</small></article>
      <article><span>Active access</span><strong>{activeCount}</strong><small>Memberships currently enabled</small></article>
      <article><span>Your role</span><strong>{roleLabels[workspace.membership.role] ?? workspace.membership.role}</strong><small>Current organisation permissions</small></article>
    </div>

    {canManage && <section className="module-panel">
      <div className="panel-title"><div><h2>Add an existing account</h2><p>The person first creates an account at /signup, then copies their user ID from My account. Add that ID here.</p></div><span className="panel-icon"><UserPlus size={18} /></span></div>
      <form action={inviteMember} className="team-add-form">
        <label>Email address *<input name="email" type="email" required maxLength={254} placeholder="person@example.com" /></label>
        <label>Display name<input name="displayName" maxLength={100} placeholder="Optional name" /></label>
        <label>Organisation role *<select name="role" defaultValue="worker">{roles.filter((role) => workspace.membership.role === "owner" || role !== "admin").map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}</select></label>
        <button type="submit">Send invitation <UserPlus size={15} /></button>
      </form>
      <details className="team-existing-account"><summary>Add an account that already exists</summary>
        <form action={addMember} className="team-add-form">
          <label>Supabase user ID *<input name="userId" required placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" /></label>
          <label>Organisation role *<select name="role" defaultValue="worker">{roles.filter((role) => workspace.membership.role === "owner" || role !== "admin").map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}</select></label>
          <button type="submit">Add existing account <UserPlus size={15} /></button>
        </form>
      </details>
      <p className="team-access-note">Invitations are sent by Supabase Auth from a trusted server-only secret key. Configure custom SMTP before inviting ordinary client addresses. The role is assigned in the organisation database, not in editable user metadata. Existing registered accounts should use the secondary workflow.</p>
    </section>}

    <section className="module-panel">
      <div className="panel-title"><div><h2>Organisation directory</h2><p>Profile details are visible only to people who share an active organisation.</p></div><span className="panel-icon"><Users size={18} /></span></div>
      {!memberships?.length ? <div className="empty-state"><Users size={24} /><b>No members found</b><span>The organisation owner should appear here.</span></div> : <div className="team-member-list">{memberships.map((member) => {
        const profile = profileMap.get(member.user_id);
        const protectedMember = member.role === "owner" || (workspace.membership.role === "admin" && member.role === "admin") || member.user_id === workspace.user.id;
        return <article className="team-member" key={member.user_id}>
          <div className="team-member-identity"><span className="team-avatar">{(profile?.display_name ?? profile?.email ?? "U").slice(0,1).toUpperCase()}</span><div><b>{profile?.display_name ?? profile?.email ?? "Account profile unavailable"}</b><small>{profile?.email ?? member.user_id}</small><small>Joined {formatter.format(new Date(member.created_at))}</small></div></div>
          <div className="team-member-controls">
            <span className={"animal-status " + (member.is_active ? "active" : "missing")}>{member.is_active ? "Active" : "Inactive"}</span>
            <span className="team-role-label">{roleLabels[member.role] ?? member.role}</span>
            {canManage && !protectedMember && <><form action={manageMember} className="team-manage-form"><input type="hidden" name="userId" value={member.user_id} /><label>Role<select name="role" defaultValue={member.role}>{roles.filter((role) => workspace.membership.role === "owner" || role !== "admin").map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}</select></label><label className="team-active-toggle"><input type="checkbox" name="isActive" defaultChecked={member.is_active} /> Active access</label><button type="submit">Save</button></form>{member.is_active && !["owner", "admin"].includes(member.role) && <details className="team-existing-account"><summary>Farm access ({assignedByUser.get(member.user_id)?.length ?? 0} assigned)</summary><form action={assignMemberFarms} className="team-manage-form"><input type="hidden" name="userId" value={member.user_id} />{workspace.farms.map((farm) => <label key={farm.id} className="team-active-toggle"><input type="checkbox" name="farmIds" value={farm.id} defaultChecked={assignedByUser.get(member.user_id)?.includes(farm.id) ?? false} /> {farm.name}</label>)}<button type="submit">Save farm access</button><small>Saving an empty selection removes farm access. New members cannot see farm records until assigned.</small></form></details>}</>}
          </div>
        </article>;
      })}</div>}
    </section>
    <div className="livestock-footnote"><ShieldCheck size={15} /> Owner memberships cannot be altered through ordinary team management. Admins cannot create or manage other admins. All membership changes are recorded in the audit ledger.</div>
  </main>;
}
