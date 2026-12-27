#!/usr/bin/env bash
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL is required}"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/bootstrap.sql

for migration in supabase/migrations/*.sql; do
  echo "Applying ${migration}"
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$migration"
done

OWNER_ID="10000000-0000-4000-8000-000000000001"
OTHER_ID="10000000-0000-4000-8000-000000000002"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "insert into auth.users(id) values ('$OWNER_ID'), ('$OTHER_ID');"

run_as_user() {
  local user_id="$1"; shift
  psql "$DATABASE_URL" -qAt -v ON_ERROR_STOP=1 -c "set role authenticated; select set_config('request.jwt.claim.sub', '$user_id', false); $*" | tail -n 1
}

AUTH_UID="$(run_as_user "$OWNER_ID" "select auth.uid()::text")"
echo "Test JWT subject: $AUTH_UID"
test "$AUTH_UID" = "$OWNER_ID"

DIRECT_ORG_ID="$(run_as_user "$OWNER_ID" "insert into public.organizations(name, created_by) values ('Policy Probe', auth.uid()) returning id")"
test -n "$DIRECT_ORG_ID"

WORKSPACE_RESULT="$(run_as_user "$OWNER_ID" "select organization_id::text || '|' || farm_id::text from public.create_workspace('Integration Test Group','Integration Farm','Kgatleng','Mochudi')")"
IFS='|' read -r ORG_ID FARM_ID <<< "$WORKSPACE_RESULT"
test -n "$ORG_ID"
test -n "$FARM_ID"

MEMBERSHIP_COUNT="$(run_as_user "$OWNER_ID" "select count(*) from public.memberships where organization_id = '$ORG_ID'")"
test "$MEMBERSHIP_COUNT" = "1"

run_as_user "$OWNER_ID" "select public.register_animal('$ORG_ID', '$FARM_ID', 'CATTLE-0001', 'Test Cow', 'Cattle', 'Tswana', 'female', '2024-01-10', '2024-02-01', 3500.00, null, null, 'Integration test animal')"

ANIMAL_COUNT="$(run_as_user "$OWNER_ID" "select count(*) from public.animals where organization_id = '$ORG_ID'")"
EVENT_COUNT="$(run_as_user "$OWNER_ID" "select count(*) from public.animal_events where organization_id = '$ORG_ID'")"
AUDIT_COUNT="$(run_as_user "$OWNER_ID" "select count(*) from public.audit_logs where organization_id = '$ORG_ID'")"
test "$ANIMAL_COUNT" = "1"
test "$EVENT_COUNT" = "1"
test "$AUDIT_COUNT" -ge "4"

OTHER_ORG_COUNT="$(run_as_user "$OTHER_ID" "select count(*) from public.organizations")"
OTHER_ANIMAL_COUNT="$(run_as_user "$OTHER_ID" "select count(*) from public.animals")"
test "$OTHER_ORG_COUNT" = "0"
test "$OTHER_ANIMAL_COUNT" = "0"

run_as_user "$OWNER_ID" "insert into storage.objects(id, bucket_id, name) values (1, 'animal-media', '$ORG_ID/animals/CATTLE-0001.jpg')"
OWNER_FILE_COUNT="$(run_as_user "$OWNER_ID" "select count(*) from storage.objects")"
OTHER_FILE_COUNT="$(run_as_user "$OTHER_ID" "select count(*) from storage.objects")"
test "$OWNER_FILE_COUNT" = "1"
test "$OTHER_FILE_COUNT" = "0"

if psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "update public.audit_logs set action = 'TAMPERED' where organization_id = '$ORG_ID';"; then
  echo "Audit log mutation unexpectedly succeeded"
  exit 1
fi

echo "Database integration checks passed: migrations, RLS isolation, atomic workspace creation, livestock registration, event/audit recording, private storage, immutable audit history."
