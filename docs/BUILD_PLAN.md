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
