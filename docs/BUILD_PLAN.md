# Bots Agric OS — Build Plan

## Delivery sequence

1. **Foundation:** application shell, Supabase clients, schema baseline, tenant isolation.
2. **Identity & setup:** sign-in, organisation onboarding, farm creation, invitations and membership management.
3. **Livestock register:** animal CRUD, tags, photos, lifecycle event ledger, derived headcounts.
4. **Health:** treatment/vaccination records, configurable schedules, due/overdue queue and reminders.
5. **Breeding:** mating records, pregnancy checks, outcomes, offspring/parentage and poultry batches/lifecycle.
6. **Growth:** weight entry, history and charts.
7. **Finance:** income/expense ledger, categories, attachments and reconciled summaries.
8. **Reports:** filters, printable reports and Excel/PDF exports.
9. **Administration:** multi-farm overview, role management, audit trail and central controls.
10. **Hardening:** tests, RLS verification, storage policies, backups, restore drill, monitoring and handover.


## Implementation snapshot — 27 December 2026

| Area | Current state | Evidence / boundary |
|---|---|---|
| Application foundation | Implemented | Next.js application, TypeScript, Supabase SSR clients and CI workflow. |
| Authentication | Implemented in code | Email/password sign-in and sign-out. Live Supabase configuration is still pending. |
| Organisation onboarding | Implemented in migrations | Atomic organisation, owner membership and first-farm creation through a narrowly scoped private database function. |
| Multi-organisation context | Implemented in code | Membership-scoped workspace loading and organisation switching. |
| Livestock register | First working slice | Registration, organisation-wide tag uniqueness, parent selection, individual profile, profile edits, private photo upload and lifecycle event history. |
| Lifecycle integrity | Implemented in migrations | Sale, death, slaughter and transfer events update current status through a controlled database function; direct status edits are blocked. |
| Health register | First working slice | Vaccination, treatment, check-up, illness and injury entries; follow-up dates; individual animal health history. |
| Breeding | First working slice | Validated parent pairing, expected check/birth dates, outcome updates and offspring parentage through the animal register. Integration tests cover valid outcomes and tenant isolation. 
| Growth | First working slice | Individual weight entry, body-condition scores, measurement history, per-animal trend lines and tenant-isolation integration test. 
| Finance | First working slice | Role-checked append-only income/expense entry, farm allocation, monthly and annual full-ledger summaries, and tenant-isolation tests. 
| Farm-level access | Database foundation implemented | New `farm_memberships` table and RLS helpers scope farm directory, livestock, animal events, health, breeding, growth, finance, poultry and animal-media metadata. Owners/admins retain organisation-wide access. New memberships default to assigned-farms-only and have no farm data access until assigned. Existing memberships are backfilled to explicit `all_farms` mode; their first assignment switches them to assigned-farms-only. Assignment UI and farm-scoped Storage object access remain outstanding. PostgreSQL integration tests cover assignment isolation. |\n| Team administration | First working slice | Self-registration, Auth profile sync, account ID page, server-side email invitations, server-side token-hash confirmation callback, invited-user password setup, shared-organisation directory, role assignment, access deactivation and owner/admin audit viewer; owner memberships protected and admin escalation restricted. Invitation delivery requires the server-only Supabase secret key and configured SMTP. Existing accounts can be linked by user ID. 
| Reports and exports | First working slice | Tenant-scoped CSV, native XLSX and paginated PDF exports for livestock, health, breeding, poultry, growth and authorised finance records. Exports accept a validated farm selector plus from/to date filters mapped to each dataset's primary event/acquisition date. Farm selection is validated against the active organisation before querying; livestock, breeding, poultry batches and finance filter directly by farm, while health and growth resolve animal IDs from the selected farm and poultry events resolve batch IDs. Health timestamps include the selected end date. Excel workbooks include filters/frozen headings; PDF text is shortened to fit landscape pages. Client-specific templates and chart packs remain. |
| Production hosting | Not configured | Dedicated Supabase project and Vercel deployment have not been provisioned. |
| Backups and recovery | Not verified | No backup/restore drill has been demonstrated. |

The status above describes repository implementation, not a live client environment. Farm assignment enforcement is implemented in the latest migration and verified in CI, but the staff assignment interface and Storage-object farm isolation are not yet complete. Database-backed screens require the dedicated Supabase project, applied migrations and configured environment variables before operational use. CI passing does not replace a live Supabase security review or client acceptance test.

## Data integrity rules

- Never overwrite a historical event to make the current state look correct. Record a correction or a new event.
- Animal headcount is derived from current animal status, not a manually editable total.
- Sale, transfer, death and slaughter are distinct lifecycle outcomes.
- Every record belongs to an organisation; farm-owned records also belong to a farm.
- Roles are checked server-side and enforced again through database RLS.
- Reminder jobs must be idempotent and retryable.
- Database backups and uploaded-object backups/recovery are separate concerns.

## Decisions still required

- Legal client/organisation name and whether users belong to one or multiple organisations.
- Number of farms, animal species, animals and staff at launch.
- Central employee scope and which roles can invite, deactivate or promote users.
- Whether farmers have independent tenant accounts or are managed under one umbrella group.
- Connectivity/offline requirements and device profile.
- Reminder channels (in-app, email, SMS or WhatsApp) and provider costs.
- Hosting region, data residency expectations, retention and recovery targets.
- Report templates, financial tax treatment and currency requirements.
- Client-approved acceptance criteria, support and maintenance terms.

## Release gates

No production launch until: RLS policies are tested with multiple users/organisations; role changes are audited; storage policies are verified; backup and restore are demonstrated; scheduled jobs are tested for duplicate prevention; and client acceptance criteria are signed off.


### Animal lifecycle history export

A separate tenant-scoped export exposes immutable animal event history (birth, purchase, sale, transfer, death, slaughter, status changes and notes) rather than relying only on the current animal register. The export supports organisation-wide or selected-farm filtering and an inclusive UTC date range, with CSV, XLSX and PDF output. It is subject to the existing 10,000-row download cap. This does not replace the need for a full animal event timeline UI or a reviewed append-only audit policy.
