# Bots Agric OS — Organisation Role Matrix

**Status:** describes the current database policy baseline in the development branch. Confirm against the live project after migrations are applied.

Organisation roles remain the authority for capabilities. The new `farm_memberships` assignment layer adds database-enforced farm scope for ordinary members. Owners and admins remain organisation-wide. New memberships default to assigned-farms-only and see no farm data until assigned. Existing memberships are explicitly backfilled to `all_farms` to avoid silently breaking current users; inserting their first farm assignment switches them to assigned-farms-only. Owners and admins remain organisation-wide. The assignment schema and RLS migration are implemented; the staff assignment interface is still pending.

| Role | Operational access | Finance | People and administration |
|---|---|---|---|
| Owner | Full organisation operations, farms, livestock, health, breeding, growth and poultry | Read and write | Invite/manage members, assign administrators, view audit history |
| Admin | Full organisation operations, farms, livestock, health, breeding, growth and poultry | Read and write | Invite/manage lower roles; cannot manage owners or other administrators; view audit history |
| Farm manager | Read and manage assigned farms and their operational records; create new farms is owner/admin-only | Read and write on assigned farms | Cannot manage memberships or view the owner/admin audit screen |
| Veterinarian | Read assigned-farm records; create health/treatment/vaccination records; upload relevant animal media | No finance-ledger access | No membership administration |
| Worker | Read assigned-farm records; register/manage animals, record lifecycle events, breeding and weights, record poultry events; upload relevant animal media | No finance-ledger access | No membership administration |
| Finance | Read assigned-farm records and financial records; create finance entries | Read and write, including finance exports, on assigned farms | No membership administration |
| Viewer | Read assigned-farm records permitted by RLS | No finance-ledger access | No membership administration |

## Enforcement notes

- The application hides controls that a role should not use, but database Row Level Security and server-side checks remain the enforcement boundary.
- Organisation membership is checked from the membership table. User-editable profile metadata is not an authority for role decisions.
- Owner memberships are protected from ordinary membership changes.
- Admins cannot promote another account to administrator or manage another administrator.
- Audit history is readable only by owners and administrators.
- Finance ledger records and finance summaries are restricted to owner, admin, farm manager and finance roles.
- Health record writes are restricted to owner, admin, farm manager and veterinarian roles.
- Farm metadata reads use farm scope. Owners/admins can create farms; owner/admin/farm managers can update farms they can access.
- `farm_memberships` assignments are managed by owners/admins. Ordinary members can read their own assignments.
- Animal events, health, growth and media inherit scope from the linked animal; poultry events inherit scope from the linked batch.
- The poultry event RPC checks the same farm assignment before recording an event.
- Animal, breeding, growth and poultry operational writes are restricted by their corresponding database policies.
- Private storage object paths and policies are still organisation-scoped. Farm-level restriction of raw Storage object access is not implemented yet; do not treat the metadata RLS change as complete file isolation.

## Client decisions required before production

1. Confirm whether workers, veterinarians and finance staff should see records from every farm in the organisation or only assigned farms.
2. Confirm whether farm managers should see and edit financial records across every farm or only their assigned farm.
3. Confirm whether a central administrator may manage all client organisations, or only a single organisation.
4. Confirm whether viewer access should include financial summaries or only non-financial operational records.
5. Approve any role changes before altering the database policies.
