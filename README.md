# Bots Agric OS

**A multi-farm operating system for the Botswana agriculture sector.**

Bots Agric OS is being built as a complete, organisation-scoped platform for farms, farmers' groups and central administrators. The application separates organisations, farms, users and records, with a traceable history of operational changes.

## Product areas

- **Livestock:** unique animal identity, profiles, acquisition details, current status and lifecycle history.
- **Animal health:** vaccinations, treatments, medicines, administration details, due dates and reminders.
- **Breeding:** mating records, pregnancy checks, expected dates, outcomes and parentage.
- **Growth:** individual weight history and growth trends.
- **Farm finance:** income, expenses, medicine/feed costs and period summaries.
- **Reports:** operational and financial reports with export workflows.
- **Team & access:** individual accounts, organisation/farm membership and role-based access.
- **Administration:** multiple farms, central oversight and audited role changes.

## Technology

- Next.js App Router + TypeScript
- Vercel for application hosting and deployments
- Supabase PostgreSQL, Auth and private Storage
- PostgreSQL Row Level Security (RLS) for organisation-level data isolation

## Current implementation

The application foundation now includes:

- Supabase email/password sign-in and sign-out actions.
- Atomic first-workspace creation (organisation, owner membership and first farm).
- Organisation-aware server-side workspace context.
- Live dashboard counts and expense totals when a Supabase project is connected.
- A first database-backed livestock register with animal identity, species, breed, sex, dates, acquisition value and notes.
- Atomic livestock registration with an initial birth, purchase or note event.
- Organisation-scoped database policies, private storage buckets and automatic audit triggers.
- Append-only lifecycle and finance ledgers.
- PostgreSQL integration tests for migration application, tenant isolation, livestock registration, storage access and audit immutability.

This is an active engineering build, not a production-ready release. Health scheduling, breeding workflows, weight capture, finance entry screens, exports, central administration and production operations remain to be completed.

## Local setup

1. Install Node.js 22 or later.
2. Copy `.env.example` to `.env.local`.
3. Create a dedicated Supabase project and set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
4. Review and apply every SQL migration in `supabase/migrations/` in filename order.
5. Run:

```bash
npm install
npm run dev
```

The dashboard can be inspected without Supabase credentials, but authentication and persisted records require a connected project. The first account must be created through Supabase Auth before using the workspace setup screen.

## Verification

GitHub Actions runs:

- TypeScript type checking.
- ESLint.
- Next.js production build.
- PostgreSQL integration tests that apply the migrations to a disposable database and test tenant boundaries.

Run the database test locally against a disposable PostgreSQL database with the PostgreSQL client installed:

```bash
DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres bash scripts/test-migrations.sh
```

## Security baseline

- Browser code uses only the Supabase publishable key. Never expose the service-role key or a Supabase secret key in a `NEXT_PUBLIC_*` variable.
- Organisation membership and roles are stored in database tables, not trusted from user-editable profile metadata.
- RLS membership checks use narrowly scoped functions in a non-exposed `private` schema to avoid recursive policy evaluation.
- Workspace creation and livestock registration execute as atomic database functions under the signed-in user's permissions.
- Lifecycle events, financial entries and audit history are append-only through authenticated access policies.
- Audit triggers record inserts, updates and deletes on the principal operational tables.
- Animal photos and farm documents use private storage buckets with organisation-scoped policies.

Managed database backups, point-in-time recovery, file-object backup, restore drills, MFA enforcement, invitation delivery, rate limiting, monitoring and formal security review must still be configured and verified for the selected production plan.

## Data and operational boundaries

- Dashboard indicators are queried from stored records; no sample farm totals are presented as live data.
- Animal status is not a manually maintained headcount. Inventory counts derive from animal records and their current statuses.
- Lifecycle and finance corrections should be recorded as new events/entries rather than rewriting history.
- Do not enter real farm records until the dedicated Supabase project has been configured, all migrations have been applied, and the integration/security checks have passed.
