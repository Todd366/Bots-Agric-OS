# Bots Agric OS

**A multi-farm operating system for the Botswana agriculture sector.**

Bots Agric OS is being built for farms, farmers' groups and central administrators. Organisations, farms, users and operational records are separated by database-enforced tenant boundaries. Changes to important records are traceable through an audit ledger.

## Product areas

- **Livestock:** animal identity, acquisition details, parentage, profiles, photographs and controlled lifecycle events.
- **Animal health:** vaccinations, treatments, medicine records, veterinary checks and database-calculated due/overdue schedules.
- **Breeding:** validated dam/sire pairing, breeding attempts, pregnancy checks, expected dates and outcomes.
- **Growth:** individual weights, body-condition scores, measurement history and trend lines.
- **Poultry:** flock placement as day 1, live bird counts, mortality, vaccination, feed costs, weight samples, transfers and slaughter.
- **Farm finance:** append-only income and expense ledger, farm allocation and full-ledger monthly/annual summaries.
- **Reports:** organisation-scoped CSV exports for livestock, health, breeding, poultry, growth and authorised finance data.
- **Farm settings:** create and edit multiple farm locations within one organisation, with inactive locations retained for historical visibility.
- **Team & access:** self-registration, email invitations, organisation directory, role assignment, access deactivation and protected owner/admin controls.
- **Audit history:** owner/admin review of database-triggered before/after snapshots.

## Technology

- Next.js App Router + TypeScript
- Vercel for application hosting and deployments
- Supabase PostgreSQL, Auth and private Storage
- PostgreSQL Row Level Security (RLS) for organisation-level data isolation

## Current implementation

The development branch contains first working slices of:

- Supabase email/password sign-in, self-registration and sign-out.
- Auth profile synchronisation and a personal account page that displays the user's ID for membership onboarding.
- Atomic first-workspace creation: organisation, owner membership and first farm.
- Multi-organisation workspace switching.
- Role-aware team directory and membership management. Owner memberships are protected; admins cannot promote or manage other admins.
- Database-backed livestock registration, organisation-wide unique tags, parent selection, individual profiles, private photographs and lifecycle history.
- Controlled animal status and farm-transfer events; direct status/farm changes are blocked.
- Health event entry, individual history and database-calculated upcoming, due-soon and overdue schedules.
- Validated breeding records, parent pairing, outcome updates and offspring parentage.
- Individual weight capture, body-condition scores and per-animal trend visualisations.
- Poultry batch tracking from placement day 1 through mortality, vaccination, feed, weight sampling, transfers and slaughter. Live counts are derived from events.
- Append-only finance entry and database-calculated monthly/annual summaries. Finance reads and exports are restricted by role.
- Tenant-scoped CSV, native XLSX and paginated PDF export endpoints, plus an owner/admin audit history viewer.
- PostgreSQL integration tests for RLS boundaries, role restrictions, profile visibility, immutable ledgers, lifecycle integrity and derived poultry/finance/health summaries.

These are repository-level implementation slices, not proof of a live client deployment. A dedicated Supabase project has not yet been provisioned for this application, migrations have not been applied to a production database, and no Vercel production deployment has been verified.

## Local setup

1. Install Node.js 22 or later.
2. Copy `.env.example` to `.env.local`.
3. Create a dedicated Supabase project and set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `NEXT_PUBLIC_SITE_URL`.
4. Review and apply every SQL migration in `supabase/migrations/` in filename order.
5. Configure Supabase Auth email confirmation, allow-list `NEXT_PUBLIC_SITE_URL/auth/callback`, and update the Confirm signup and Invite user templates to pass `token_hash` and `type` to the server callback. See the deployment runbook for the exact template links. For invitations, set `SUPABASE_SECRET_KEY` as a server-only environment variable and configure custom SMTP; never expose the secret with a `NEXT_PUBLIC_` prefix.
6. Run:

```bash
npm install
npm run dev
```

After Supabase is connected, the first account can register through `/signup` and create the initial organisation/farm. An owner/admin can invite a new person by email and assign an organisation role. Existing accounts can also be linked by sharing the user ID from **My account**. Email invitations require `SUPABASE_SECRET_KEY` (or the legacy server-only `SUPABASE_SERVICE_ROLE_KEY`) and configured Supabase Auth email delivery. Supabase's default SMTP is restricted to project-team addresses and low send rates; configure custom SMTP before inviting ordinary client users.

## Verification

GitHub Actions runs:

- TypeScript type checking.
- ESLint.
- Next.js production build.
- PostgreSQL integration tests that apply migrations to a disposable database and exercise tenant isolation, role policies and operational integrity.

Run the database test locally against a disposable PostgreSQL database with the PostgreSQL client installed:

```bash
DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres bash scripts/test-migrations.sh
```

## Security baseline

- Browser code uses only the Supabase publishable key. Never expose a service-role or secret key in a `NEXT_PUBLIC_*` variable.
- Organisation membership and roles are stored in database tables, not trusted from user-editable profile metadata.
- Membership checks use narrowly scoped functions in a non-exposed `private` schema to avoid recursive RLS evaluation.
- First-workspace creation is atomic and runs through a narrowly scoped private security-definer function that validates the signed-in user.
- Animal status and farm transfers must be recorded through a validated lifecycle function.
- Animal events, health records, weight records, poultry events, finance entries and audit logs are append-only through authenticated access policies.
- Poultry headcount changes are serialized and validated against the current live count in PostgreSQL.
- Finance records and summaries are restricted to owner, admin, farm manager and finance roles.
- Profiles are visible only to the user and people sharing an active organisation.
- Animal photographs and other private files use organisation-scoped Storage policies.

Managed database backups, point-in-time recovery, file-object backup, restore drills, MFA enforcement, invitation delivery, rate limiting, monitoring, live Supabase security advisories and formal security review must still be configured and verified for the selected production plan.

## Roles and permissions

See [the organisation role matrix](docs/ROLE_MATRIX.md) for the current permission baseline and decisions that still require client approval. Current roles apply across the whole organisation; per-farm membership boundaries are not implemented yet.

## Deployment and handover

See [the deployment runbook](docs/DEPLOYMENT_RUNBOOK.md) for Supabase/Vercel setup, Auth invitation configuration, backup and restore planning, release acceptance and client handover. The runbook is a preparation guide; completing it and recording evidence are separate release requirements.

## Data and operational boundaries

- Dashboard indicators are queried from stored records; no sample farm totals are presented as live data.
- Animal headcounts derive from animal status and controlled lifecycle events.
- Poultry live counts derive from placement, mortality, transfer and slaughter events.
- Health due status and finance period totals are calculated in PostgreSQL, not inferred from the latest screen rows.
- CSV, native XLSX workbooks and paginated landscape PDF reports are available. XLSX/CSV preserve complete field values; PDF cell text is shortened to fit the page. Client-specific templates, multi-sheet statements and chart packs remain future work.
- Do not enter real farm records until a dedicated Supabase project is configured, all migrations are applied, and live security and operational acceptance tests are completed.
