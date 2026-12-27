# Security boundaries — organisation ownership and evidence storage

This document records the controls introduced by the access-class and owner-invariant migration.

## Financial evidence

- Financial evidence is stored in the private `financial-evidence` bucket.
- Read and upload access is restricted to owner, administrator, farm manager and finance roles.
- Authenticated users receive no update or delete policy for this bucket. Corrections should be represented by a new object and a new ledger/audit reference rather than replacing the original evidence.
- Animal media and general farm documents use separate bucket policies; access to those buckets must not imply access to financial evidence.

## Organisation ownership

- Every organisation must retain at least one active owner.
- Membership identity (`organization_id` and `user_id`) cannot be reassigned through membership updates.
- Before an active owner is demoted, deactivated or deleted, a trigger locks the parent organisation row and checks for another active owner.
- The authenticated role has the SQL table privilege needed for membership deletion to reach row-level security and the trigger. The privilege alone does not grant authority: the membership RLS policy and owner-invariant trigger remain mandatory enforcement layers.
- An administrator cannot remove an owner. Owner membership changes require an active owner, and the final active owner cannot be removed.

## Verification boundary

The PostgreSQL integration suite tests:
- finance evidence visibility for owner, finance and worker roles;
- denial of worker uploads to the financial-evidence bucket;
- rejection of updates to financial evidence;
- authenticated membership table privileges;
- rejection of administrator deletion of an owner membership;
- rejection of deletion or deactivation of the final active owner.

This is a database-level control baseline, not a substitute for a production security review. The migration must be applied and tested in the intended Supabase project before real client records are stored.
