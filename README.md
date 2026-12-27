# Bots Agric OS

**A multi-farm operating system for the Botswana agriculture sector.**

Bots Agric OS is being built as a complete, organisation-scoped platform for livestock and farm operations. It is designed for farms, farmer groups and central administrators while preserving clear boundaries between organisations, farms, users and records.

## Product areas

- **Livestock register:** unique animal identity, profiles, photos, acquisition details and lifecycle history.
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
- Supabase PostgreSQL, Auth, Storage and Realtime
- Row Level Security (RLS) for organisation-level data isolation

## Repository status

The repository initially contained only a README. The first implementation foundation adds the Next.js application shell, module navigation, Supabase client setup and the first multi-tenant database migration. This is an active build, not a production-ready release.

## Local setup

1. Install Node.js 22 or later.
2. Copy `.env.example` to `.env.local`.
3. Create a Supabase project and set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
4. Review and apply the SQL migration in `supabase/migrations/` to that project.
5. Run:

```bash
npm install
npm run dev
```

The dashboard can be inspected without Supabase credentials, but authentication and persisted data are not available until a project is connected.

## Security baseline

- No service-role key is exposed to browser code.
- Every public application table in the initial schema has RLS enabled.
- User membership and role data is stored in database tables, not trusted from user-editable profile metadata.
- Operational data is scoped by organisation membership.
- Audit history is designed to be append-only; privileged audit-write workflows are not yet implemented.
- File storage buckets and policies must be added before uploading production animal photos or documents.

## Important implementation boundaries

The dashboard's blank indicators are intentional. They do not imply real farm data. The initial UI is a foundation and module map. Workflows, validations, scheduled reminders, file handling, exports, backups, recovery tests and production access reviews remain to be implemented and verified. Do not use this build for live farm operations yet.
