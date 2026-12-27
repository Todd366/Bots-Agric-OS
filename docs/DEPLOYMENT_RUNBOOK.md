# Bots Agric OS — Deployment and Handover Runbook

**Status:** preparation guide; not evidence of a live deployment.

## 1. Before creating production infrastructure

Confirm the following with the client:

- Legal organisation name and authorised owner.
- Initial farm names, districts and localities.
- Named staff and the role each person requires.
- Livestock species, poultry production types and launch headcounts.
- Reporting periods, currency, financial categories and required report layouts.
- Email sender identity and SMTP provider.
- Data retention, recovery point and recovery time expectations.
- Who owns the Supabase organisation, project, Vercel team and domain.

Create a dedicated Supabase project for Bots Agric OS. Do not reuse an unrelated personal or client project.

## 2. Supabase project configuration

1. Create the dedicated project in the client-approved region and plan.
2. Record the project URL and publishable key.
3. Set the application environment variables in both Vercel Preview and Production (and in `.env.local` for local development):
   - `NEXT_PUBLIC_SUPABASE_URL` — project API URL from the dedicated Supabase project.
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — modern `sb_publishable_` key; legacy anon keys are supported only for compatibility.
   - `NEXT_PUBLIC_SITE_URL` — exact HTTPS origin of the deployment, without a path or trailing slash. Use the Preview URL for Preview and the production domain for Production.
   - `SUPABASE_SECRET_KEY` — server-only `sb_secret_` key, required for staff email invitations. If this is absent, core application functions can run but invitation delivery is unavailable.
4. Keep Preview and Production pointed at the intended matching Supabase environment. Do not connect a public Preview deployment to production client data.
5. Confirm `/api/health` returns HTTP 200 and reports `appConfigured: true`. The endpoint reports configuration presence only; it does not prove database connectivity, migration completeness, SMTP delivery or backup readiness.
6. Keep the secret key out of source control, browser code, build output and all `NEXT_PUBLIC_*` variables.
7. Review all SQL files in `supabase/migrations/` and apply them in ascending filename order using the approved migration workflow.
8. Confirm that the private schema, RLS policies, functions, triggers, views, storage buckets and storage policies exist.
9. Review Supabase security and performance issues after migrations. Resolve critical findings before importing live data.

## 3. Supabase Auth and invitation delivery

1. Enable email/password authentication.
2. Keep email confirmation enabled for production.
3. Set the correct Site URL and allow-list the production and staging callback URLs.
4. Configure a custom SMTP provider and verify sender/domain authentication before inviting client staff.
5. Configure the **Confirm signup** email template link as `{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=email`.
6. Configure the **Invite user** email template link as `{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=invite`. These links send the one-time token hash to the server callback, which verifies it and stores the session in secure cookies; do not use a browser-only fragment-token flow for this SSR application.
7. Review invitation, confirmation and password-reset email templates, then set invitation expiry and email rate limits to the client's requirements.
8. Test invitation delivery to an external address, token verification, password setup, sign-in and role-scoped access.

The application calls the Auth Admin invitation API only from a server action using `SUPABASE_SECRET_KEY` (or the documented legacy fallback). A role is assigned through the organisation membership database function; no role is trusted from editable user metadata.

## 4. Vercel deployment

1. Connect the approved GitHub repository to the client's Vercel team.
2. Select the production branch only after the pull request has been reviewed and merged.
3. Add the environment variables for Preview and Production separately.
4. Add the Supabase production URL to the Auth redirect allow-list.
5. Deploy a Preview environment first.
6. Run the acceptance checklist in section 7 against Preview.
7. Promote to Production only after the client approves the test results.

Do not put the Supabase secret key in any client-side environment variable.

## 5. Initial workspace setup

1. The authorised organisation owner creates their account through `/signup`.
2. The owner signs in and creates the organisation and first farm through `/setup`.
3. The owner checks the organisation name, currency and first farm details.
4. The owner invites each staff member through **Team & access**.
5. Assign the least-privileged organisation role needed for each person's work.
6. Open each staff member's **Farm access** control and assign only the farms they need. Owners and admins remain organisation-wide; newly invited operational staff have no farm visibility until assigned.
7. Confirm that each invitee accepts the email and can sign in.
8. Register livestock and poultry batches only after farm names and tags have been checked.

Existing accounts can be linked using the account ID from **My account** if email invitation is unavailable.

## 6. Backups and recovery

Backups are not configured or verified by this repository alone. Before production use:

- Confirm the database backup and point-in-time recovery features included in the selected Supabase plan.
- Record the actual backup retention period and recovery point objective.
- Confirm how private Storage objects are backed up; database backups do not by themselves prove that uploaded animal photographs and documents can be restored.
- Define who can request and approve a restore.
- Restore a backup into a separate non-production project.
- Verify organisation, farm, animal, health, breeding, poultry, finance, audit and Storage records after restoration.
- Record the restore date, duration, missing records and corrective actions.
- Repeat the drill on a schedule agreed with the client.

Do not describe the service as backed up until the plan, retention and restore test have been evidenced.

## 7. Release acceptance checklist

### Identity and tenant boundaries

- [ ] Two organisations can be created without sharing records.
- [ ] A user in Organisation A cannot read or mutate Organisation B data.
- [ ] An inactive member loses access after their session is refreshed or revoked as configured.
- [ ] An administrator cannot promote another administrator.
- [ ] Owner membership cannot be removed through ordinary team management.
- [ ] An invitee receives an email, accepts it and receives only the assigned role.

### Farms and livestock

- [ ] One organisation can create and edit multiple farm locations.
- [ ] Farm names are unique within the organisation.
- [ ] Animal tags are unique across the organisation.
- [ ] Animal profile edits do not overwrite lifecycle history.
- [ ] Sale, transfer, death and slaughter remain distinct events.
- [ ] A transfer records both the outgoing and receiving farm.
- [ ] Current headcounts agree with lifecycle events.

### Health, breeding and production

- [ ] Health records preserve medicine, dosage, administrator and administration date.
- [ ] Upcoming, due and overdue schedules use the correct local date.
- [ ] Breeding parent pairing rejects invalid or cross-organisation animals.
- [ ] Offspring parentage is linked to the correct animals.
- [ ] Poultry placement starts day numbering at day 1.
- [ ] Poultry mortality and slaughter cannot exceed the current live bird count.
- [ ] Poultry event history remains visible after a batch is completed.

### Finance and reports

- [ ] Only authorised roles can read and export financial records.
- [ ] Finance totals reconcile to the underlying append-only entries.
- [ ] CSV exports open correctly and do not execute formula-like cell content.
- [ ] XLSX exports open in Microsoft Excel and LibreOffice without repair warnings.
- [ ] PDF exports paginate, show the correct organisation and reporting date, and remain readable.
- [ ] Export row limits and any PDF text shortening are understood by users.

### Operations and recovery

- [ ] Production and Preview environment variables are distinct and point to their matching Supabase environments.
- [ ] `/api/health` returns HTTP 200 and `appConfigured: true` in both deployment environments.
- [ ] Invitation readiness is confirmed separately; `invitationsConfigured: true` is required before staff email invitations.
- [ ] SMTP delivery and allowed redirects are tested.
- [ ] Supabase security checks have no unresolved critical issues.
- [ ] Database backup settings are recorded.
- [ ] Storage object backup and restore are tested separately.
- [ ] A full restore drill has been completed and signed off.
- [ ] Client acceptance and operational ownership are documented.

## 8. Handover records

Keep the following with the client:

- Supabase project ownership and authorised administrators.
- Vercel project ownership and deployment access.
- Domain and DNS ownership.
- SMTP provider ownership and sender configuration.
- Environment variable names and rotation procedure (never store secret values in this document).
- Migration version and deployment commit.
- Backup retention and restore drill evidence.
- Staff role list and access review schedule.
- Incident contact, support terms and change approval process.
