# Bots Agric OS — Organisation Role Matrix

**Status:** describes the current database policy baseline in the development branch. Confirm against the live project after migrations are applied.

Membership roles apply at the **organisation level**. A user assigned to an organisation currently has the same role across every active farm in that organisation. Per-farm user assignments and farm-specific visibility boundaries are not implemented yet.

| Role | Operational access | Finance | People and administration |
|---|---|---|---|
| Owner | Full organisation operations, farms, livestock, health, breeding, growth and poultry | Read and write | Invite/manage members, assign administrators, view audit history |
| Admin | Full organisation operations, farms, livestock, health, breeding, growth and poultry | Read and write | Invite/manage lower roles; cannot manage owners or other administrators; view audit history |
| Farm manager | Manage farm locations and operational records across the organisation | Read and write | Cannot manage memberships or view the owner/admin audit screen |
| Veterinarian | Read organisation records; create health/treatment/vaccination records; upload relevant animal media | No finance-ledger access | No membership administration |
| Worker | Read organisation records; register/manage animals, record lifecycle events, breeding and weights, record poultry events; upload relevant animal media | No finance-ledger access | No membership administration |
| Finance | Read general organisation records and financial records; create finance entries | Read and write, including finance exports | No membership administration |
| Viewer | Read organisation records permitted by RLS | No finance-ledger access | No membership administration |

## Enforcement notes

- The application hides controls that a role should not use, but database Row Level Security and server-side checks remain the enforcement boundary.
- Organisation membership is checked from the membership table. User-editable profile metadata is not an authority for role decisions.
- Owner memberships are protected from ordinary membership changes.
- Admins cannot promote another account to administrator or manage another administrator.
- Audit history is readable only by owners and administrators.
- Finance ledger records and finance summaries are restricted to owner, admin, farm manager and finance roles.
- Health record writes are restricted to owner, admin, farm manager and veterinarian roles.
- Farm metadata writes are restricted to owner, admin and farm manager roles.
- Animal, breeding, growth and poultry operational writes are restricted by their corresponding database policies.
- Private storage access is organisation-scoped. More granular per-farm file permissions are not implemented yet.

## Client decisions required before production

1. Confirm whether workers, veterinarians and finance staff should see records from every farm in the organisation or only assigned farms.
2. Confirm whether farm managers should see and edit financial records across every farm or only their assigned farm.
3. Confirm whether a central administrator may manage all client organisations, or only a single organisation.
4. Confirm whether viewer access should include financial summaries or only non-financial operational records.
5. Approve any role changes before altering the database policies.

## Storage access classes — migration 004

The following rules are implemented by `202612270004_access_class_and_owner_invariants.sql` and must be verified by the database integration suite:

| Bucket | Read | Create | Update | Delete |
|---|---|---|---|---|
| `animal-media` | Active organisation members | Owner, admin, farm manager, veterinarian, worker | Same as create | Owner, admin, farm manager |
| `farm-documents` | Active organisation members | Owner, admin, farm manager, veterinarian, worker, finance | Same as create | Owner, admin, farm manager |
| `financial-evidence` | Owner, admin, farm manager, finance | Same as read | No authenticated update policy | No authenticated delete policy |

Financial evidence is append-only for authenticated users. Corrections should be represented by a new object and a new reference, not silent replacement. This bucket policy does not yet bind each object to a specific finance-entry row; that is a separate integrity improvement.

## Owner continuity invariant — migration 004

- Every organisation must retain at least one active owner.
- Only an active owner may remove, deactivate or demote an owner membership.
- Membership identity (`organization_id`, `user_id`) cannot be reassigned through UPDATE.
- The invoker-scoped database trigger takes a transaction-scoped advisory lock derived from the organisation UUID before checking the remaining active-owner count, serializing concurrent changes without granting the trigger elevated table privileges.
- The Team interface is not the security boundary; direct authenticated table mutations are tested as well.

