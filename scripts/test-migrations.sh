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
WORKER_ID="10000000-0000-4000-8000-000000000003"
NEW_ID="10000000-0000-4000-8000-000000000004"
FINANCE_ID="10000000-0000-4000-8000-000000000005"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "insert into auth.users(id, email, raw_user_meta_data) values ('$OWNER_ID', 'owner@example.test', jsonb_build_object('full_name','Test Owner')), ('$OTHER_ID', 'other@example.test', '{}'::jsonb), ('$WORKER_ID', 'worker@example.test', jsonb_build_object('full_name','Test Worker')), ('$NEW_ID', 'new@example.test', jsonb_build_object('full_name','New Member')), ('$FINANCE_ID', 'finance@example.test', jsonb_build_object('full_name','Finance User'));"

run_as_user() {
  local user_id="$1"; shift
  psql "$DATABASE_URL" -qAt -v ON_ERROR_STOP=1 -c "set role authenticated; select set_config('request.jwt.claim.sub', '$user_id', false); $*" | tail -n 1
}

AUTH_UID="$(run_as_user "$OWNER_ID" "select auth.uid()::text")"
echo "Test JWT subject: $AUTH_UID"
test "$AUTH_UID" = "$OWNER_ID"

WORKSPACE_RESULT="$(run_as_user "$OWNER_ID" "select organization_id::text || '|' || farm_id::text from public.create_workspace('Integration Test Group','Integration Farm','Kgatleng','Mochudi')")"
IFS='|' read -r ORG_ID FARM_ID <<< "$WORKSPACE_RESULT"
test -n "$ORG_ID"
test -n "$FARM_ID"
SECOND_FARM_ID="$(run_as_user "$OWNER_ID" "insert into public.farms(organization_id, name) values ('$ORG_ID', 'Second Integration Farm') returning id")"
test -n "$SECOND_FARM_ID"

MEMBERSHIP_COUNT="$(run_as_user "$OWNER_ID" "select count(*) from public.memberships where organization_id = '$ORG_ID'")"
test "$MEMBERSHIP_COUNT" = "1"
run_as_user "$OWNER_ID" "insert into public.memberships(organization_id, user_id, role, is_active) values ('$ORG_ID', '$WORKER_ID', 'worker', true)"

OWNER_PROFILE_EMAIL="$(run_as_user "$OWNER_ID" "select email from public.profiles where id = '$OWNER_ID'")"
WORKER_PROFILE_NAME="$(run_as_user "$OWNER_ID" "select display_name from public.profiles where id = '$WORKER_ID'")"
OTHER_PROFILE_COUNT="$(run_as_user "$OWNER_ID" "select count(*) from public.profiles where id = '$OTHER_ID'")"
test "$OWNER_PROFILE_EMAIL" = "owner@example.test"
test "$WORKER_PROFILE_NAME" = "Test Worker"
test "$OTHER_PROFILE_COUNT" = "0"

run_as_user "$OWNER_ID" "select public.add_organization_member('$ORG_ID', '$NEW_ID', 'viewer')"
run_as_user "$OWNER_ID" "select public.add_organization_member('$ORG_ID', '$FINANCE_ID', 'finance')"
NEW_ROLE="$(run_as_user "$OWNER_ID" "select role from public.memberships where organization_id = '$ORG_ID' and user_id = '$NEW_ID'")"
test "$NEW_ROLE" = "viewer"
run_as_user "$OWNER_ID" "select public.manage_organization_member('$ORG_ID', '$NEW_ID', 'worker', true)"
NEW_ROLE="$(run_as_user "$OWNER_ID" "select role from public.memberships where organization_id = '$ORG_ID' and user_id = '$NEW_ID'")"
test "$NEW_ROLE" = "worker"
run_as_user "$OWNER_ID" "select public.manage_organization_member('$ORG_ID', '$NEW_ID', 'worker', false)"
NEW_ACTIVE="$(run_as_user "$OWNER_ID" "select is_active::text from public.memberships where organization_id = '$ORG_ID' and user_id = '$NEW_ID'")"
test "$NEW_ACTIVE" = "false"

run_as_user "$OWNER_ID" "select public.register_animal('$ORG_ID', '$FARM_ID', 'CATTLE-0001', 'Test Cow', 'Cattle', 'Tswana', 'female', '2024-01-10', '2024-02-01', 3500.00, null, null, 'Integration test animal')"

ANIMAL_ID="$(run_as_user "$OWNER_ID" "select id::text from public.animals where organization_id = '$ORG_ID' and tag_number = 'CATTLE-0001'")"
ANIMAL_COUNT="$(run_as_user "$OWNER_ID" "select count(*) from public.animals where organization_id = '$ORG_ID'")"
test "$ANIMAL_COUNT" = "1"

run_as_user "$OWNER_ID" "insert into public.health_records(organization_id, animal_id, record_type, treatment_name, medicine, dosage, administered_at, next_due_at, administered_by) values ('$ORG_ID', '$ANIMAL_ID', 'vaccination', 'Annual booster', 'Vaccine A', '2 ml', now(), now() + interval '1 year', '$OWNER_ID')"
HEALTH_COUNT="$(run_as_user "$OWNER_ID" "select count(*) from public.health_records where organization_id = '$ORG_ID'")"
OTHER_HEALTH_COUNT="$(run_as_user "$OTHER_ID" "select count(*) from public.health_records")"
test "$HEALTH_COUNT" = "1"
test "$OTHER_HEALTH_COUNT" = "0"
if run_as_user "$OWNER_ID" "update public.health_records set notes = 'tampered' where organization_id = '$ORG_ID'"; then
  echo "Health history unexpectedly allowed an update"
  exit 1
fi

run_as_user "$OWNER_ID" "insert into public.health_records(organization_id, animal_id, record_type, treatment_name, administered_at, next_due_at, administered_by) values ('$ORG_ID', '$ANIMAL_ID', 'vaccination', 'Overdue booster', now() - interval '1 year', now() - interval '1 day', '$OWNER_ID')"
OVERDUE_COUNT="$(run_as_user "$OWNER_ID" "select count(*) from public.health_schedule where organization_id = '$ORG_ID' and due_status = 'overdue'")"
OTHER_SCHEDULE_COUNT="$(run_as_user "$OTHER_ID" "select count(*) from public.health_schedule")"
test "$OVERDUE_COUNT" = "1"
test "$OTHER_SCHEDULE_COUNT" = "0"

run_as_user "$OWNER_ID" "select public.register_animal('$ORG_ID', '$FARM_ID', 'CATTLE-0002', 'Test Bull', 'Cattle', 'Tswana', 'male', null, '2024-02-01', 2500.00, null, null, 'Integration test sire')"
MALE_ID="$(run_as_user "$OWNER_ID" "select id::text from public.animals where organization_id = '$ORG_ID' and tag_number = 'CATTLE-0002'")"
BREEDING_ID="$(run_as_user "$OWNER_ID" "select public.record_breeding('$ORG_ID', '$FARM_ID', '$ANIMAL_ID', '$MALE_ID', current_date, current_date + 30, current_date + 280, 'Integration breeding record')")"
run_as_user "$OWNER_ID" "select public.update_breeding_outcome('$ORG_ID', '$BREEDING_ID', 'confirmed_pregnant', current_date + 30, null)"
BREEDING_OUTCOME="$(run_as_user "$OWNER_ID" "select outcome from public.breeding_records where id = '$BREEDING_ID' and organization_id = '$ORG_ID'")"
OTHER_BREEDING_COUNT="$(run_as_user "$OTHER_ID" "select count(*) from public.breeding_records")"
test "$BREEDING_OUTCOME" = "confirmed_pregnant"
test "$OTHER_BREEDING_COUNT" = "0"

run_as_user "$OWNER_ID" "insert into public.weight_records(organization_id, animal_id, measured_at, weight_kg, body_condition_score, recorded_by) values ('$ORG_ID', '$ANIMAL_ID', current_date, 245.50, 3.5, '$OWNER_ID')"
WEIGHT_COUNT="$(run_as_user "$OWNER_ID" "select count(*) from public.weight_records where organization_id = '$ORG_ID'")"
OTHER_WEIGHT_COUNT="$(run_as_user "$OTHER_ID" "select count(*) from public.weight_records")"
test "$WEIGHT_COUNT" = "1"
test "$OTHER_WEIGHT_COUNT" = "0"
if run_as_user "$OWNER_ID" "update public.weight_records set weight_kg = 1 where organization_id = '$ORG_ID'"; then
  echo "Weight history unexpectedly allowed an update"
  exit 1
fi

POULTRY_BATCH_ID="$(run_as_user "$OWNER_ID" "select public.register_poultry_batch('$ORG_ID', '$FARM_ID', 'BROILER-TEST-001', 'broiler', 'Cobb 500', current_date - 42, 100, 'Test hatchery', 35.00, 'Integration batch')")"
run_as_user "$WORKER_ID" "select public.record_poultry_batch_event('$ORG_ID', '$POULTRY_BATCH_ID', 'mortality', current_date - 40, 2, null, null, null, null, 'Two early losses')"
run_as_user "$WORKER_ID" "select public.record_poultry_batch_event('$ORG_ID', '$POULTRY_BATCH_ID', 'vaccination', current_date - 35, 0, 25.00, null, 'Newcastle vaccine', '1 dose', 'First vaccination')"
POULTRY_LIVE_COUNT="$(run_as_user "$OWNER_ID" "select live_count::text from public.poultry_batch_summary where id = '$POULTRY_BATCH_ID' and organization_id = '$ORG_ID'")"
POULTRY_AGE_DAYS="$(run_as_user "$OWNER_ID" "select age_days::text from public.poultry_batch_summary where id = '$POULTRY_BATCH_ID'")"
OTHER_POULTRY_COUNT="$(run_as_user "$OTHER_ID" "select count(*) from public.poultry_batch_summary")"
test "$POULTRY_LIVE_COUNT" = "98"
test "$POULTRY_AGE_DAYS" -ge "42"
test "$OTHER_POULTRY_COUNT" = "0"
run_as_user "$OWNER_ID" "select public.record_poultry_batch_event('$ORG_ID', '$POULTRY_BATCH_ID', 'slaughter', current_date, 98, null, null, null, null, 'Final slaughter')"
POULTRY_STATUS="$(run_as_user "$OWNER_ID" "select current_status from public.poultry_batch_summary where id = '$POULTRY_BATCH_ID'")"
POULTRY_FINAL_COUNT="$(run_as_user "$OWNER_ID" "select live_count::text from public.poultry_batch_summary where id = '$POULTRY_BATCH_ID'")"
test "$POULTRY_STATUS" = "completed"
test "$POULTRY_FINAL_COUNT" = "0"
if run_as_user "$OWNER_ID" "update public.poultry_batches set initial_count = 999 where id = '$POULTRY_BATCH_ID'"; then
  echo "Poultry batch headcount unexpectedly allowed a direct update"
  exit 1
fi

if run_as_user "$WORKER_ID" "insert into public.poultry_batch_events(organization_id, batch_id, event_type, event_date, quantity, recorded_by) values ('$ORG_ID', '$POULTRY_BATCH_ID', 'mortality', current_date, 1, '$WORKER_ID')"; then
  echo "Direct poultry event insertion unexpectedly succeeded"
  exit 1
fi
if run_as_user "$OWNER_ID" "select public.record_poultry_batch_event('$ORG_ID', '$POULTRY_BATCH_ID', 'mortality', current_date, 1, null, null, null, null, 'Overdraw test')"; then
  echo "Poultry event exceeded the live count"
  exit 1
fi

run_as_user "$OWNER_ID" "select public.record_animal_event('$ORG_ID', '$ANIMAL_ID', 'transfer_out', now(), '{}'::jsonb, 'Test transfer out', null)"
if run_as_user "$OWNER_ID" "update public.animals set farm_id = '$SECOND_FARM_ID' where id = '$ANIMAL_ID'"; then
  echo "Direct animal farm transfer unexpectedly succeeded"
  exit 1
fi
run_as_user "$OWNER_ID" "select public.record_animal_event('$ORG_ID', '$ANIMAL_ID', 'transfer_in', now(), '{}'::jsonb, 'Test transfer in', '$SECOND_FARM_ID')"
ANIMAL_FARM_ID="$(run_as_user "$OWNER_ID" "select farm_id::text from public.animals where id = '$ANIMAL_ID'")"
test "$ANIMAL_FARM_ID" = "$SECOND_FARM_ID"

run_as_user "$OWNER_ID" "select public.record_animal_event('$ORG_ID', '$ANIMAL_ID', 'death', now(), '{}'::jsonb, 'Test death event', null)"
ANIMAL_STATUS="$(run_as_user "$OWNER_ID" "select status from public.animals where id = '$ANIMAL_ID'")"
EVENT_COUNT="$(run_as_user "$OWNER_ID" "select count(*) from public.animal_events where organization_id = '$ORG_ID'")"
AUDIT_COUNT="$(run_as_user "$OWNER_ID" "select count(*) from public.audit_logs where organization_id = '$ORG_ID'")"
test "$ANIMAL_STATUS" = "deceased"
test "$EVENT_COUNT" = "5"
test "$AUDIT_COUNT" -ge "6"

if run_as_user "$OWNER_ID" "update public.animals set status = 'active' where id = '$ANIMAL_ID'"; then
  echo "Direct animal status change unexpectedly succeeded"
  exit 1
fi

if run_as_user "$OWNER_ID" "update public.animal_events set notes = 'tampered' where animal_id = '$ANIMAL_ID' and event_type = 'purchase'"; then
  echo "Animal event history unexpectedly allowed an update"
  exit 1
fi
INITIAL_EVENT_NOTE="$(run_as_user "$OWNER_ID" "select notes from public.animal_events where animal_id = '$ANIMAL_ID' order by created_at asc limit 1")"
test "$INITIAL_EVENT_NOTE" = "Initial registration"

run_as_user "$OWNER_ID" "insert into storage.objects(id, bucket_id, name) values (1, 'animal-media', '$ORG_ID/$ANIMAL_ID/CATTLE-0001.jpg')"
run_as_user "$OWNER_ID" "insert into public.animal_media(organization_id, animal_id, storage_path, content_type, byte_size, uploaded_by) values ('$ORG_ID', '$ANIMAL_ID', '$ORG_ID/$ANIMAL_ID/CATTLE-0001.jpg', 'image/jpeg', 4096, '$OWNER_ID')"
MEDIA_COUNT="$(run_as_user "$OWNER_ID" "select count(*) from public.animal_media where organization_id = '$ORG_ID'")"
OTHER_MEDIA_COUNT="$(run_as_user "$OTHER_ID" "select count(*) from public.animal_media")"
test "$MEDIA_COUNT" = "1"
test "$OTHER_MEDIA_COUNT" = "0"

run_as_user "$OWNER_ID" "insert into public.finance_entries(organization_id, farm_id, entry_type, category, description, amount, occurred_on, recorded_by) values ('$ORG_ID', '$FARM_ID', 'expense', 'feed', 'Integration feed purchase', 125.50, current_date, '$OWNER_ID')"
if run_as_user "$OWNER_ID" "update public.finance_entries set amount = 1 where organization_id = '$ORG_ID' and description = 'Integration feed purchase'"; then
  echo "Finance ledger unexpectedly allowed an update"
  exit 1
fi
FINANCE_AMOUNT="$(run_as_user "$OWNER_ID" "select amount::text from public.finance_entries where organization_id = '$ORG_ID' and description = 'Integration feed purchase'")"
test "$FINANCE_AMOUNT" = "125.50"
MONTH_EXPENSE="$(run_as_user "$OWNER_ID" "select expense_total::text from public.finance_monthly_summary where organization_id = '$ORG_ID' and month_start = date_trunc('month', current_date)::date")"
YEAR_EXPENSE="$(run_as_user "$OWNER_ID" "select expense_total::text from public.finance_annual_summary where organization_id = '$ORG_ID' and report_year = extract(year from current_date)::integer")"
OTHER_FINANCE_SUMMARY_COUNT="$(run_as_user "$OTHER_ID" "select count(*) from public.finance_monthly_summary")"
test "$MONTH_EXPENSE" = "125.50"
test "$YEAR_EXPENSE" = "125.50"
test "$OTHER_FINANCE_SUMMARY_COUNT" = "0"
WORKER_FINANCE_COUNT="$(run_as_user "$WORKER_ID" "select count(*) from public.finance_entries where organization_id = '$ORG_ID'")"
WORKER_ANIMAL_COUNT="$(run_as_user "$WORKER_ID" "select count(*) from public.animals where organization_id = '$ORG_ID'")"
test "$WORKER_FINANCE_COUNT" = "0"
test "$WORKER_ANIMAL_COUNT" = "2"

OTHER_ORG_COUNT="$(run_as_user "$OTHER_ID" "select count(*) from public.organizations")"
OTHER_ANIMAL_COUNT="$(run_as_user "$OTHER_ID" "select count(*) from public.animals")"
test "$OTHER_ORG_COUNT" = "0"
test "$OTHER_ANIMAL_COUNT" = "0"

# Financial evidence is private to finance-authorised roles and append-only.
run_as_user "$OWNER_ID" "insert into storage.objects(id, bucket_id, name) values (2, 'financial-evidence', '$ORG_ID/receipts/test-invoice.pdf')"
OWNER_FINANCIAL_FILE_COUNT="$(run_as_user "$OWNER_ID" "select count(*) from storage.objects where bucket_id = 'financial-evidence'")"
FINANCE_FINANCIAL_FILE_COUNT="$(run_as_user "$FINANCE_ID" "select count(*) from storage.objects where bucket_id = 'financial-evidence'")"
WORKER_FINANCIAL_FILE_COUNT="$(run_as_user "$WORKER_ID" "select count(*) from storage.objects where bucket_id = 'financial-evidence'")"
test "$OWNER_FINANCIAL_FILE_COUNT" = "1"
test "$FINANCE_FINANCIAL_FILE_COUNT" = "1"
test "$WORKER_FINANCIAL_FILE_COUNT" = "0"
if psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "set role authenticated; select set_config('request.jwt.claim.sub', '$WORKER_ID', false); insert into storage.objects(id, bucket_id, name) values (3, 'financial-evidence', '$ORG_ID/receipts/worker-upload.pdf');"; then
  echo "Worker unexpectedly uploaded financial evidence"
  exit 1
fi
run_as_user "$FINANCE_ID" "update storage.objects set name = '$ORG_ID/receipts/replaced.pdf' where id = 2"
FINANCIAL_EVIDENCE_NAME="$(run_as_user "$OWNER_ID" "select name from storage.objects where id = 2")"
test "$FINANCIAL_EVIDENCE_NAME" = "$ORG_ID/receipts/test-invoice.pdf"

OWNER_FILE_COUNT="$(run_as_user "$OWNER_ID" "select count(*) from storage.objects")"
OTHER_FILE_COUNT="$(run_as_user "$OTHER_ID" "select count(*) from storage.objects")"
test "$OWNER_FILE_COUNT" = "2"
test "$OTHER_FILE_COUNT" = "0"

if psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "update public.audit_logs set action = 'TAMPERED' where organization_id = '$ORG_ID';"; then
  echo "Audit log mutation unexpectedly succeeded"
  exit 1
fi

# Membership DELETE is intentionally revoked; only selected columns may be updated.
MEMBERSHIP_DELETE_GRANT="$(psql "$DATABASE_URL" -qAt -c "select has_table_privilege('authenticated', 'public.memberships', 'DELETE')")"
MEMBERSHIP_ROLE_UPDATE_GRANT="$(psql "$DATABASE_URL" -qAt -c "select has_column_privilege('authenticated', 'public.memberships', 'role', 'UPDATE')")"
MEMBERSHIP_ACTIVE_UPDATE_GRANT="$(psql "$DATABASE_URL" -qAt -c "select has_column_privilege('authenticated', 'public.memberships', 'is_active', 'UPDATE')")"
test "$MEMBERSHIP_DELETE_GRANT" = "f"
test "$MEMBERSHIP_ROLE_UPDATE_GRANT" = "t"
test "$MEMBERSHIP_ACTIVE_UPDATE_GRANT" = "t"

# An administrator cannot deactivate or demote an owner through the permitted column grants.
run_as_user "$OWNER_ID" "select public.manage_organization_member('$ORG_ID', '$NEW_ID', 'admin', true)"
if run_as_user "$NEW_ID" "update public.memberships set is_active = false where organization_id = '$ORG_ID' and user_id = '$OWNER_ID'"; then
  :
fi
ADMIN_OWNER_ACTIVE="$(run_as_user "$OWNER_ID" "select is_active::text from public.memberships where organization_id = '$ORG_ID' and user_id = '$OWNER_ID'")"
test "$ADMIN_OWNER_ACTIVE" = "true"
if run_as_user "$NEW_ID" "update public.memberships set role = 'viewer' where organization_id = '$ORG_ID' and user_id = '$OWNER_ID'"; then
  :
fi
ADMIN_OWNER_ROLE="$(run_as_user "$OWNER_ID" "select role::text from public.memberships where organization_id = '$ORG_ID' and user_id = '$OWNER_ID'")"
test "$ADMIN_OWNER_ROLE" = "owner"

# Direct-table attempts must not remove or deactivate the only active owner.
if psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "set role authenticated; select set_config('request.jwt.claim.sub', '$OWNER_ID', false); delete from public.memberships where organization_id = '$ORG_ID' and user_id = '$OWNER_ID';"; then
  echo "Final owner membership unexpectedly deleted"
  exit 1
fi
if run_as_user "$OWNER_ID" "update public.memberships set is_active = false where organization_id = '$ORG_ID' and user_id = '$OWNER_ID'"; then
  :
fi
OWNER_STILL_ACTIVE="$(run_as_user "$OWNER_ID" "select is_active::text from public.memberships where organization_id = '$ORG_ID' and user_id = '$OWNER_ID'")"
test "$OWNER_STILL_ACTIVE" = "true"
if run_as_user "$OWNER_ID" "update public.memberships set role = 'viewer' where organization_id = '$ORG_ID' and user_id = '$OWNER_ID'"; then
  :
fi
OWNER_STILL_OWNER="$(run_as_user "$OWNER_ID" "select role::text from public.memberships where organization_id = '$ORG_ID' and user_id = '$OWNER_ID'")"
test "$OWNER_STILL_OWNER" = "owner"

echo "Database integration checks passed: migrations, RLS isolation, atomic workspace creation, livestock registration, event/audit recording, private storage, immutable audit history."
