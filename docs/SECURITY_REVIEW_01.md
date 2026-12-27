# Security Review 01 — Farm OS

**Status:** Development-branch static review and proposed correction.  
**Review date:** 2026-12-27  
**Scope:** initial schema, private Storage policies, security hardening migration, role matrix and migration integration tests.

## Findings and disposition

| Finding | Initial state | Correction |
|---|---|---|
| Finance table rows broadly readable | Initial migration temporarily adds a generic member-read policy | Migration 003 replaces it with role-restricted finance SELECT; existing integration test checks worker visibility is zero |
| Financial evidence readable by all organisation members | Confirmed in migration 003 Storage SELECT policy | Migration 004 separates financial-evidence SELECT from operational buckets |
| Financial evidence writable/replacable by operational roles | Confirmed in migration 003 Storage INSERT/UPDATE policy | Migration 004 restricts INSERT to finance-authorised roles and provides no authenticated UPDATE/DELETE policy |
| Final owner could be demoted/deactivated through permitted column updates | Migration 003 revokes direct membership DELETE and grants only selected column updates; the remaining owner-change path still needs an invariant | Migration 004 adds an invoker-scoped trigger with a transaction-scoped advisory lock; only an active owner may modify an owner membership and at least one active owner must remain |
| Per-farm visibility | Not implemented | Remains unresolved and must be decided before client rollout if users are assigned to individual farms |

## Migration 004

`supabase/migrations/202612270004_access_class_and_owner_invariants.sql`:

- Replaces the broad Storage policies with bucket-specific rules.
- Keeps animal media and general farm documents separate from financial evidence.
- Makes financial evidence append-only for authenticated users.
- Prevents membership identity reassignment.
- Protects the final active owner, including concurrent membership-removal attempts by locking the parent organisation row.

## Test coverage added

`scripts/test-migrations.sh` now includes checks for:
- owner and finance-role access to financial evidence;
- worker denial for financial-evidence reads and uploads;
- authenticated financial-evidence replacement being ineffective;
- membership DELETE privilege remains revoked; administrator attempts to demote/deactivate an owner are rejected;
- final-owner deactivation/demotion being rejected.

The tests run only when the GitHub Actions PostgreSQL integration job executes against a clean database. A migration file and test assertions are not themselves evidence that the test has passed.

## Remaining limitations

- Farm-level membership and row visibility are not implemented.
- General farm-document visibility is organisation-wide pending client-approved classification.
- Financial-evidence objects are not yet cryptographically or relationally bound to an individual finance ledger entry.
- No production Supabase environment, production migration, live data or deployment was accessed.
- This review is not a full penetration test or independent security certification.
