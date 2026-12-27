-- Security and workspace integrity hardening.
-- Membership lookups live in a non-exposed schema to avoid recursive RLS evaluation.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.has_org_access(
  p_organization_id uuid,
  p_roles public.member_role[] default null
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select auth.uid()) is not null
    and exists (
      select 1
      from public.memberships m
      where m.organization_id = p_organization_id
        and m.user_id = (select auth.uid())
        and m.is_active
        and (p_roles is null or m.role = any(p_roles))
    );
$$;

create or replace function private.is_org_creator(p_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select auth.uid()) is not null
    and exists (
      select 1 from public.organizations o
      where o.id = p_organization_id
        and o.created_by = (select auth.uid())
    );
$$;

revoke all on function private.has_org_access(uuid, public.member_role[]) from public, anon;
revoke all on function private.is_org_creator(uuid) from public, anon;
grant execute on function private.has_org_access(uuid, public.member_role[]) to authenticated;
grant execute on function private.is_org_creator(uuid) to authenticated;

-- Remove policies that queried memberships directly and could recurse.
drop policy if exists "members read their organizations" on public.organizations;
drop policy if exists "owners create organizations" on public.organizations;
drop policy if exists "admins update organizations" on public.organizations;
drop policy if exists "members read memberships" on public.memberships;
drop policy if exists "owners admins manage memberships" on public.memberships;
drop policy if exists "organisation creator claims owner membership" on public.memberships;
drop policy if exists "farms_member_read" on public.farms;
drop policy if exists "animals_member_read" on public.animals;
drop policy if exists "animal_events_member_read" on public.animal_events;
drop policy if exists "health_records_member_read" on public.health_records;
drop policy if exists "breeding_records_member_read" on public.breeding_records;
drop policy if exists "weight_records_member_read" on public.weight_records;
drop policy if exists "finance_entries_member_read" on public.finance_entries;
drop policy if exists "farm managers write farms" on public.farms;
drop policy if exists "operational roles write animals" on public.animals;
drop policy if exists "operational roles write animal events" on public.animal_events;
drop policy if exists "health roles write health records" on public.health_records;
drop policy if exists "managers write breeding records" on public.breeding_records;
drop policy if exists "workers write weights" on public.weight_records;
drop policy if exists "finance roles write entries" on public.finance_entries;
drop policy if exists "admins read audit logs" on public.audit_logs;

create policy "members read their organizations" on public.organizations
for select to authenticated
using (private.has_org_access(id));

create policy "owners create organizations" on public.organizations
for insert to authenticated
with check (created_by = (select auth.uid()));

create policy "owners and admins update organizations" on public.organizations
for update to authenticated
using (private.has_org_access(id, array['owner','admin']::public.member_role[]))
with check (private.has_org_access(id, array['owner','admin']::public.member_role[]));

create policy "members read memberships" on public.memberships
for select to authenticated
using (private.has_org_access(organization_id));

create policy "owners and admins manage memberships" on public.memberships
for all to authenticated
using (private.has_org_access(organization_id, array['owner','admin']::public.member_role[]))
with check (
  private.has_org_access(organization_id, array['owner']::public.member_role[])
  or (
    private.has_org_access(organization_id, array['admin']::public.member_role[])
    and role not in ('owner','admin')
  )
);

create policy "organisation creator claims owner membership" on public.memberships
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and role = 'owner'
  and private.is_org_creator(organization_id)
);

create policy "organisation members read farms" on public.farms
for select to authenticated using (private.has_org_access(organization_id));
create policy "farm managers write farms" on public.farms
for all to authenticated
using (private.has_org_access(organization_id, array['owner','admin','farm_manager']::public.member_role[]))
with check (private.has_org_access(organization_id, array['owner','admin','farm_manager']::public.member_role[]));

create policy "organisation members read animals" on public.animals
for select to authenticated using (private.has_org_access(organization_id));
create policy "operational roles write animals" on public.animals
for all to authenticated
using (private.has_org_access(organization_id, array['owner','admin','farm_manager','worker']::public.member_role[]))
with check (private.has_org_access(organization_id, array['owner','admin','farm_manager','worker']::public.member_role[]));

create policy "organisation members read animal events" on public.animal_events
for select to authenticated using (private.has_org_access(organization_id));
create policy "operational roles write animal events" on public.animal_events
for all to authenticated
using (private.has_org_access(organization_id, array['owner','admin','farm_manager','worker']::public.member_role[]))
with check (private.has_org_access(organization_id, array['owner','admin','farm_manager','worker']::public.member_role[]));

create policy "organisation members read health records" on public.health_records
for select to authenticated using (private.has_org_access(organization_id));
create policy "health roles write health records" on public.health_records
for all to authenticated
using (private.has_org_access(organization_id, array['owner','admin','farm_manager','veterinarian']::public.member_role[]))
with check (private.has_org_access(organization_id, array['owner','admin','farm_manager','veterinarian']::public.member_role[]));

create policy "organisation members read breeding records" on public.breeding_records
for select to authenticated using (private.has_org_access(organization_id));
create policy "managers write breeding records" on public.breeding_records
for all to authenticated
using (private.has_org_access(organization_id, array['owner','admin','farm_manager','worker']::public.member_role[]))
with check (private.has_org_access(organization_id, array['owner','admin','farm_manager','worker']::public.member_role[]));

create policy "organisation members read weights" on public.weight_records
for select to authenticated using (private.has_org_access(organization_id));
create policy "workers write weights" on public.weight_records
for all to authenticated
using (private.has_org_access(organization_id, array['owner','admin','farm_manager','worker']::public.member_role[]))
with check (private.has_org_access(organization_id, array['owner','admin','farm_manager','worker']::public.member_role[]));

drop policy if exists "organisation members read finance" on public.finance_entries;
create policy "finance roles read entries" on public.finance_entries
for select to authenticated using (private.has_org_access(
  organization_id,
  array['owner','admin','farm_manager','finance']::public.member_role[]
));
create policy "finance roles write entries" on public.finance_entries
for all to authenticated
using (private.has_org_access(organization_id, array['owner','admin','farm_manager','finance']::public.member_role[]))
with check (private.has_org_access(organization_id, array['owner','admin','farm_manager','finance']::public.member_role[]));

create policy "admins read audit logs" on public.audit_logs
for select to authenticated
using (private.has_org_access(organization_id, array['owner','admin']::public.member_role[]));

-- The workspace is created atomically: organisation, owner membership and first farm.
-- Workspace creation is the one bootstrap operation that needs a narrowly scoped
-- privilege boundary: a new member has no organisation membership yet, so ordinary
-- tenant RLS cannot authorize the first organisation, owner membership and farm.
create or replace function private.create_workspace(
  p_organization_name text,
  p_farm_name text,
  p_district text default null,
  p_village text default null
)
returns table (organization_id uuid, farm_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_organization_id uuid;
  v_farm_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_organization_name, ''))) not between 2 and 160 then
    raise exception 'Organisation name must contain 2 to 160 characters' using errcode = '22023';
  end if;
  if length(trim(coalesce(p_farm_name, ''))) not between 2 and 120 then
    raise exception 'Farm name must contain 2 to 120 characters' using errcode = '22023';
  end if;

  insert into public.organizations (name, created_by)
  values (trim(p_organization_name), v_user_id)
  returning id into v_organization_id;

  insert into public.memberships (organization_id, user_id, role, is_active)
  values (v_organization_id, v_user_id, 'owner', true);

  insert into public.farms (organization_id, name, district, village)
  values (v_organization_id, trim(p_farm_name), nullif(trim(p_district), ''), nullif(trim(p_village), ''))
  returning id into v_farm_id;

  return query select v_organization_id, v_farm_id;
end;
$$;
revoke all on function private.create_workspace(text, text, text, text) from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.create_workspace(text, text, text, text) to authenticated;

create or replace function public.create_workspace(
  p_organization_name text,
  p_farm_name text,
  p_district text default null,
  p_village text default null
)
returns table (organization_id uuid, farm_id uuid)
language sql
security invoker
set search_path = ''
as $$
  select * from private.create_workspace(
    p_organization_name, p_farm_name, p_district, p_village
  );
$$;
revoke all on function public.create_workspace(text, text, text, text) from public, anon;
grant execute on function public.create_workspace(text, text, text, text) to authenticated;

-- Automatically record important data changes. The trigger is narrowly scoped;
-- normal authenticated users cannot insert, update or delete audit rows directly.
create or replace function private.write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before jsonb;
  v_after jsonb;
  v_row jsonb;
  v_org_id uuid;
  v_record_id text;
begin
  if tg_op = 'INSERT' then
    v_after := to_jsonb(new);
    v_row := v_after;
  elsif tg_op = 'UPDATE' then
    v_before := to_jsonb(old);
    v_after := to_jsonb(new);
    v_row := v_after;
  else
    v_before := to_jsonb(old);
    v_row := v_before;
  end if;

  v_org_id := case when tg_table_name = 'organizations' then (v_row ->> 'id')::uuid else (v_row ->> 'organization_id')::uuid end;
  v_record_id := coalesce(v_row ->> 'id', v_row ->> 'user_id');

  if v_org_id is not null then
    insert into public.audit_logs (
      organization_id, actor_id, action, table_name, record_id, before_data, after_data
    ) values (
      v_org_id, (select auth.uid()), tg_op, tg_table_name, v_record_id, v_before, v_after
    );
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function private.write_audit_log() from public, anon, authenticated;

create or replace function private.prevent_audit_log_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Audit history is append-only' using errcode = '42501';
end;
$$;
revoke all on function private.prevent_audit_log_mutation() from public, anon, authenticated;

drop trigger if exists audit_logs_immutable on public.audit_logs;
create trigger audit_logs_immutable before update or delete on public.audit_logs
for each row execute function private.prevent_audit_log_mutation();

do $$
declare t text;
begin
  foreach t in array array[
    'organizations','memberships','farms','animals','animal_events',
    'health_records','breeding_records','weight_records','finance_entries'
  ] loop
    execute format('drop trigger if exists %I on public.%I', 'audit_' || t, t);
    execute format(
      'create trigger %I after insert or update or delete on public.%I for each row execute function private.write_audit_log()',
      'audit_' || t, t
    );
  end loop;
end $$;

-- Explicit table grants are still constrained by the RLS policies above.
grant select, insert, update, delete on
  public.organizations, public.memberships, public.farms, public.animals,
  public.animal_events, public.health_records, public.breeding_records,
  public.weight_records, public.finance_entries to authenticated;
grant select on public.audit_logs to authenticated;

-- Replace storage policies that performed recursive membership-table lookups.
drop policy if exists "organisation members read private farm files" on storage.objects;
drop policy if exists "farm roles upload private farm files" on storage.objects;
drop policy if exists "farm roles update private farm files" on storage.objects;
drop policy if exists "farm admins delete private farm files" on storage.objects;

create policy "organisation members read private farm files"
on storage.objects for select to authenticated
using (
  bucket_id in ('animal-media','farm-documents','financial-evidence')
  and private.has_org_access(((storage.foldername(name))[1])::uuid)
);

create policy "farm roles upload private farm files"
on storage.objects for insert to authenticated
with check (
  bucket_id in ('animal-media','farm-documents','financial-evidence')
  and private.has_org_access(
    ((storage.foldername(name))[1])::uuid,
    array['owner','admin','farm_manager','veterinarian','worker','finance']::public.member_role[]
  )
);

create policy "farm roles update private farm files"
on storage.objects for update to authenticated
using (
  bucket_id in ('animal-media','farm-documents','financial-evidence')
  and private.has_org_access(
    ((storage.foldername(name))[1])::uuid,
    array['owner','admin','farm_manager','veterinarian','worker','finance']::public.member_role[]
  )
)
with check (
  bucket_id in ('animal-media','farm-documents','financial-evidence')
  and private.has_org_access(
    ((storage.foldername(name))[1])::uuid,
    array['owner','admin','farm_manager','veterinarian','worker','finance']::public.member_role[]
  )
);

create policy "farm admins delete private farm files"
on storage.objects for delete to authenticated
using (
  bucket_id in ('animal-media','farm-documents','financial-evidence')
  and private.has_org_access(
    ((storage.foldername(name))[1])::uuid,
    array['owner','admin','farm_manager']::public.member_role[]
  )
);


-- Atomic livestock registration with its initial lifecycle event.
create or replace function public.register_animal(
  p_organization_id uuid,
  p_farm_id uuid,
  p_tag_number text,
  p_name text,
  p_species text,
  p_breed text default null,
  p_sex public.animal_sex default 'unknown',
  p_date_of_birth date default null,
  p_acquired_at date default null,
  p_acquisition_price numeric default null,
  p_mother_id uuid default null,
  p_father_id uuid default null,
  p_notes text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_animal_id uuid;
  v_event_type public.animal_event_type;
  v_event_date date;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if not private.has_org_access(
    p_organization_id,
    array['owner','admin','farm_manager','worker']::public.member_role[]
  ) then
    raise exception 'You do not have permission to register livestock' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.farms f
    where f.id = p_farm_id and f.organization_id = p_organization_id and f.is_active
  ) then
    raise exception 'Select an active farm in this organisation' using errcode = '22023';
  end if;
  if length(trim(coalesce(p_tag_number, ''))) not between 1 and 80 then
    raise exception 'Animal tag must contain 1 to 80 characters' using errcode = '22023';
  end if;
  if length(trim(coalesce(p_species, ''))) not between 1 and 80 then
    raise exception 'Species is required' using errcode = '22023';
  end if;
  if p_acquisition_price is not null and p_acquisition_price < 0 then
    raise exception 'Acquisition price cannot be negative' using errcode = '22023';
  end if;
  if p_mother_id is not null and not exists (
    select 1 from public.animals a
    where a.id = p_mother_id and a.organization_id = p_organization_id and a.sex = 'female'
  ) then
    raise exception 'Mother must be a female animal in this organisation' using errcode = '22023';
  end if;
  if p_father_id is not null and not exists (
    select 1 from public.animals a
    where a.id = p_father_id and a.organization_id = p_organization_id and a.sex = 'male'
  ) then
    raise exception 'Father must be a male animal in this organisation' using errcode = '22023';
  end if;

  insert into public.animals (
    organization_id, farm_id, tag_number, name, species, breed, sex,
    date_of_birth, acquired_at, acquisition_price, mother_id, father_id,
    notes, created_by
  ) values (
    p_organization_id, p_farm_id, trim(p_tag_number), nullif(trim(p_name), ''),
    trim(p_species), nullif(trim(p_breed), ''), coalesce(p_sex, 'unknown'),
    p_date_of_birth, p_acquired_at, p_acquisition_price, p_mother_id, p_father_id,
    nullif(trim(p_notes), ''), (select auth.uid())
  )
  returning id into v_animal_id;

  v_event_type := case
    when p_acquired_at is not null then 'purchase'::public.animal_event_type
    when p_date_of_birth is not null then 'birth'::public.animal_event_type
    else 'note'::public.animal_event_type
  end;
  v_event_date := coalesce(p_acquired_at, p_date_of_birth, current_date);

  insert into public.animal_events (
    organization_id, animal_id, event_type, occurred_at, details, notes, recorded_by
  ) values (
    p_organization_id,
    v_animal_id,
    v_event_type,
    v_event_date::timestamptz,
    jsonb_build_object('tag_number', trim(p_tag_number), 'species', trim(p_species),
      'acquisition_price', p_acquisition_price, 'breed', nullif(trim(p_breed), '')),
    'Initial registration',
    (select auth.uid())
  );

  return v_animal_id;
end;
$$;
revoke all on function public.register_animal(uuid, uuid, text, text, text, text, public.animal_sex, date, date, numeric, uuid, uuid, text) from public, anon;
grant execute on function public.register_animal(uuid, uuid, text, text, text, text, public.animal_sex, date, date, numeric, uuid, uuid, text) to authenticated;


-- Lifecycle and financial entries are append-only. Corrections are new entries,
-- while the current animal profile remains editable and fully audited.
drop policy if exists "operational roles write animal events" on public.animal_events;
create policy "operational roles append animal events" on public.animal_events
for insert to authenticated
with check (private.has_org_access(
  organization_id,
  array['owner','admin','farm_manager','worker']::public.member_role[]
));

drop policy if exists "finance roles write entries" on public.finance_entries;
create policy "finance roles append entries" on public.finance_entries
for insert to authenticated
with check (private.has_org_access(
  organization_id,
  array['owner','admin','farm_manager','finance']::public.member_role[]
));


-- Animal status can only change together with a lifecycle event.
create or replace function private.guard_animal_status_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (
    new.status is distinct from old.status
    or new.farm_id is distinct from old.farm_id
  ) and current_setting('app.allow_animal_status_transition', true) is distinct from 'on' then
    raise exception 'Use record_animal_event for animal status and farm transfers' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_animal_status_change() from public, anon, authenticated;

drop trigger if exists animals_status_requires_event on public.animals;
create trigger animals_status_requires_event
before update of status, farm_id on public.animals
for each row execute function private.guard_animal_status_change();

create or replace function public.record_animal_event(
  p_organization_id uuid,
  p_animal_id uuid,
  p_event_type public.animal_event_type,
  p_occurred_at timestamptz,
  p_details jsonb default '{}'::jsonb,
  p_notes text default null,
  p_new_farm_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_current_status public.animal_status;
  v_new_status public.animal_status;
  v_current_farm_id uuid;
  v_target_farm_id uuid;
  v_event_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if not private.has_org_access(
    p_organization_id,
    array['owner','admin','farm_manager','worker']::public.member_role[]
  ) then
    raise exception 'You do not have permission to record animal events' using errcode = '42501';
  end if;
  if p_occurred_at is null then
    raise exception 'Event date is required' using errcode = '22023';
  end if;

  select a.status, a.farm_id
    into v_current_status, v_current_farm_id
  from public.animals a
  where a.id = p_animal_id and a.organization_id = p_organization_id
  for update;

  if not found then
    raise exception 'Animal not found in this organisation' using errcode = 'P0002';
  end if;

  v_target_farm_id := v_current_farm_id;
  case p_event_type
    when 'sale' then v_new_status := 'sold';
    when 'death' then v_new_status := 'deceased';
    when 'slaughter' then v_new_status := 'slaughtered';
    when 'transfer_out' then v_new_status := 'transferred';
    when 'transfer_in' then
      if v_current_status <> 'transferred' then
        raise exception 'Only a transferred animal can be received into a farm' using errcode = '22023';
      end if;
      if p_new_farm_id is null or not exists (
        select 1 from public.farms f
        where f.id = p_new_farm_id and f.organization_id = p_organization_id and f.is_active
      ) then
        raise exception 'Choose an active destination farm in this organisation' using errcode = '22023';
      end if;
      v_new_status := 'active';
      v_target_farm_id := p_new_farm_id;
    when 'status_change' then
      begin
        v_new_status := nullif(p_details ->> 'new_status', '')::public.animal_status;
      exception when invalid_text_representation then
        raise exception 'Status change requires a valid new_status in event details' using errcode = '22023';
      end;
      if v_new_status not in ('active','missing') then
        raise exception 'Manual status changes are limited to active or missing' using errcode = '22023';
      end if;
    else
      v_new_status := null;
  end case;

  if v_new_status is not null then
    if v_new_status = v_current_status then
      raise exception 'Animal already has that status' using errcode = '22023';
    end if;
    if p_event_type <> 'transfer_in'
      and not (v_current_status = 'active' or (v_current_status = 'missing' and v_new_status = 'active')) then
      raise exception 'This lifecycle transition is not valid from the current status' using errcode = '22023';
    end if;

    perform set_config('app.allow_animal_status_transition', 'on', true);
    update public.animals
    set status = v_new_status,
        farm_id = v_target_farm_id,
        updated_at = now()
    where id = p_animal_id and organization_id = p_organization_id;
  end if;

  insert into public.animal_events (
    organization_id, animal_id, event_type, occurred_at, details, notes, recorded_by
  ) values (
    p_organization_id,
    p_animal_id,
    p_event_type,
    p_occurred_at,
    coalesce(p_details, '{}'::jsonb) || jsonb_build_object(
      'previous_status', v_current_status,
      'new_status', coalesce(v_new_status, v_current_status),
      'farm_id', v_target_farm_id
    ),
    nullif(trim(p_notes), ''),
    (select auth.uid())
  )
  returning id into v_event_id;

  return v_event_id;
end;
$$;
revoke all on function public.record_animal_event(uuid, uuid, public.animal_event_type, timestamptz, jsonb, text, uuid) from public, anon;
grant execute on function public.record_animal_event(uuid, uuid, public.animal_event_type, timestamptz, jsonb, text, uuid) to authenticated;

-- Media metadata is kept in Postgres; the actual file remains in a private Storage bucket.
create table if not exists public.animal_media (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  animal_id uuid not null,
  storage_path text not null unique,
  content_type text not null check (content_type in ('image/jpeg','image/png','image/webp')),
  byte_size integer not null check (byte_size between 1 and 10485760),
  uploaded_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  foreign key (animal_id, organization_id) references public.animals(id, organization_id),
  check (storage_path like organization_id::text || '/%')
);

alter table public.animal_media enable row level security;
create policy "organisation members read animal media" on public.animal_media
for select to authenticated using (private.has_org_access(organization_id));
create policy "operational roles add animal media" on public.animal_media
for insert to authenticated with check (
  uploaded_by = (select auth.uid())
  and private.has_org_access(
    organization_id,
    array['owner','admin','farm_manager','veterinarian','worker']::public.member_role[]
  )
);
create policy "uploader or farm manager deletes animal media" on public.animal_media
for delete to authenticated using (
  uploaded_by = (select auth.uid())
  or private.has_org_access(organization_id, array['owner','admin','farm_manager']::public.member_role[])
);
grant select, insert, delete on public.animal_media to authenticated;

drop trigger if exists audit_animal_media on public.animal_media;
create trigger audit_animal_media after insert or delete on public.animal_media
for each row execute function private.write_audit_log();

-- Animal identifiers are unique across the entire organisation, not merely within one farm.
create unique index if not exists animals_organization_tag_number_uidx
on public.animals(organization_id, tag_number);


-- Read-only schedule projection. SECURITY INVOKER preserves health_records RLS
-- for every caller while deriving due status from the database clock.
create or replace view public.health_schedule
with (security_invoker = true)
as
select
  h.id,
  h.organization_id,
  h.animal_id,
  h.record_type,
  h.treatment_name,
  h.medicine,
  h.dosage,
  h.administered_at,
  h.next_due_at,
  case
    when h.next_due_at < now() then 'overdue'
    when h.next_due_at < now() + interval '30 days' then 'due_soon'
    else 'upcoming'
  end as due_status
from public.health_records h
where h.next_due_at is not null;

grant select on public.health_schedule to authenticated;


-- Breeding events validate animal sex and tenant ownership inside PostgreSQL.
create or replace function public.record_breeding(
  p_organization_id uuid,
  p_farm_id uuid,
  p_female_animal_id uuid,
  p_male_animal_id uuid,
  p_breeding_date date,
  p_expected_check_date date default null,
  p_expected_birth_date date default null,
  p_notes text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_female_sex public.animal_sex;
  v_male_sex public.animal_sex;
  v_record_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if not private.has_org_access(
    p_organization_id,
    array['owner','admin','farm_manager','worker']::public.member_role[]
  ) then
    raise exception 'You do not have permission to record breeding events' using errcode = '42501';
  end if;
  if p_breeding_date is null then
    raise exception 'Breeding date is required' using errcode = '22023';
  end if;
  if p_expected_check_date is not null and p_expected_check_date < p_breeding_date then
    raise exception 'Expected check date cannot be before breeding date' using errcode = '22023';
  end if;
  if p_expected_birth_date is not null and p_expected_birth_date < p_breeding_date then
    raise exception 'Expected birth date cannot be before breeding date' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.farms f
    where f.id = p_farm_id and f.organization_id = p_organization_id and f.is_active
  ) then
    raise exception 'Select an active farm in this organisation' using errcode = '22023';
  end if;

  select a.sex into v_female_sex
  from public.animals a
  where a.id = p_female_animal_id and a.organization_id = p_organization_id
  for key share;
  if not found or v_female_sex <> 'female' then
    raise exception 'Female parent must be a female animal in this organisation' using errcode = '22023';
  end if;

  if p_male_animal_id is not null then
    select a.sex into v_male_sex
    from public.animals a
    where a.id = p_male_animal_id and a.organization_id = p_organization_id
    for key share;
    if not found or v_male_sex <> 'male' then
      raise exception 'Male parent must be a male animal in this organisation' using errcode = '22023';
    end if;
  end if;

  insert into public.breeding_records (
    organization_id, farm_id, female_animal_id, male_animal_id,
    breeding_date, expected_check_date, expected_birth_date, outcome,
    notes, recorded_by
  ) values (
    p_organization_id, p_farm_id, p_female_animal_id, p_male_animal_id,
    p_breeding_date, p_expected_check_date, p_expected_birth_date, 'pending',
    nullif(trim(p_notes), ''), (select auth.uid())
  )
  returning id into v_record_id;

  return v_record_id;
end;
$$;
revoke all on function public.record_breeding(uuid, uuid, uuid, uuid, date, date, date, text) from public, anon;
grant execute on function public.record_breeding(uuid, uuid, uuid, uuid, date, date, date, text) to authenticated;

create or replace function public.update_breeding_outcome(
  p_organization_id uuid,
  p_record_id uuid,
  p_outcome text,
  p_checked_at date default null,
  p_notes text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_record_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if not private.has_org_access(
    p_organization_id,
    array['owner','admin','farm_manager','worker']::public.member_role[]
  ) then
    raise exception 'You do not have permission to update breeding outcomes' using errcode = '42501';
  end if;
  if p_outcome is null or p_outcome not in ('pending','confirmed_pregnant','not_pregnant','birth','unsuccessful','unknown') then
    raise exception 'Invalid breeding outcome' using errcode = '22023';
  end if;

  update public.breeding_records
  set outcome = p_outcome,
      checked_at = coalesce(p_checked_at, checked_at),
      notes = coalesce(nullif(trim(p_notes), ''), notes)
  where id = p_record_id and organization_id = p_organization_id
  returning id into v_record_id;

  if v_record_id is null then
    raise exception 'Breeding record not found in this organisation' using errcode = 'P0002';
  end if;
  return v_record_id;
end;
$$;
revoke all on function public.update_breeding_outcome(uuid, uuid, text, date, text) from public, anon;
grant execute on function public.update_breeding_outcome(uuid, uuid, text, date, text) to authenticated;


-- Financial summaries aggregate the full ledger while preserving source-table RLS.
create or replace view public.finance_monthly_summary
with (security_invoker = true)
as
select
  organization_id,
  currency_code,
  date_trunc('month', occurred_on)::date as month_start,
  coalesce(sum(amount) filter (where entry_type = 'income'), 0)::numeric(14,2) as income_total,
  coalesce(sum(amount) filter (where entry_type = 'expense'), 0)::numeric(14,2) as expense_total,
  (coalesce(sum(amount) filter (where entry_type = 'income'), 0)
    - coalesce(sum(amount) filter (where entry_type = 'expense'), 0))::numeric(14,2) as net_total,
  count(*)::bigint as entry_count
from public.finance_entries
group by organization_id, currency_code, date_trunc('month', occurred_on)::date;

create or replace view public.finance_annual_summary
with (security_invoker = true)
as
select
  organization_id,
  currency_code,
  extract(year from occurred_on)::integer as report_year,
  coalesce(sum(amount) filter (where entry_type = 'income'), 0)::numeric(14,2) as income_total,
  coalesce(sum(amount) filter (where entry_type = 'expense'), 0)::numeric(14,2) as expense_total,
  (coalesce(sum(amount) filter (where entry_type = 'income'), 0)
    - coalesce(sum(amount) filter (where entry_type = 'expense'), 0))::numeric(14,2) as net_total,
  count(*)::bigint as entry_count
from public.finance_entries
group by organization_id, currency_code, extract(year from occurred_on)::integer;

grant select on public.finance_monthly_summary, public.finance_annual_summary to authenticated;


-- Public profile directory exposes only users who share an active organisation.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

create or replace function private.can_view_profile(p_target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select auth.uid()) is not null
    and (
      p_target_user_id = (select auth.uid())
      or exists (
        select 1
        from public.memberships viewer
        join public.memberships target
          on target.organization_id = viewer.organization_id
        where viewer.user_id = (select auth.uid())
          and viewer.is_active
          and target.user_id = p_target_user_id
          and target.is_active
      )
    );
$$;
revoke all on function private.can_view_profile(uuid) from public, anon;
grant execute on function private.can_view_profile(uuid) to authenticated;

create policy "users see profiles in shared organisations" on public.profiles
for select to authenticated using (private.can_view_profile(id));
grant select on public.profiles to authenticated;

create or replace function private.sync_auth_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles(id, email, display_name)
  values (
    new.id,
    new.email,
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '')), '')
  )
  on conflict (id) do update
    set email = excluded.email,
        display_name = coalesce(excluded.display_name, public.profiles.display_name),
        updated_at = now();
  return new;
end;
$$;
revoke all on function private.sync_auth_profile() from public, anon, authenticated;

drop trigger if exists on_auth_user_profile_sync on auth.users;
create trigger on_auth_user_profile_sync
after insert or update of email, raw_user_meta_data on auth.users
for each row execute function private.sync_auth_profile();

insert into public.profiles(id, email, display_name)
select
  u.id,
  u.email,
  nullif(trim(coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', '')), '')
from auth.users u
on conflict (id) do update
set email = excluded.email,
    display_name = coalesce(excluded.display_name, public.profiles.display_name),
    updated_at = now();

-- Membership permissions are separated by operation. Owner memberships cannot
-- be created, edited or removed through ordinary team-management operations.
drop policy if exists "owners and admins manage memberships" on public.memberships;
create policy "owners and admins add memberships" on public.memberships
for insert to authenticated
with check (
  role <> 'owner'
  and (
    private.has_org_access(organization_id, array['owner']::public.member_role[])
    or (
      private.has_org_access(organization_id, array['admin']::public.member_role[])
      and role not in ('admin','owner')
    )
  )
);
create policy "owners and admins update memberships" on public.memberships
for update to authenticated
using (
  role <> 'owner'
  and private.has_org_access(organization_id, array['owner','admin']::public.member_role[])
)
with check (
  role <> 'owner'
  and (user_id <> (select auth.uid()) or is_active)
  and (
    private.has_org_access(organization_id, array['owner']::public.member_role[])
    or (
      private.has_org_access(organization_id, array['admin']::public.member_role[])
      and role not in ('admin','owner')
    )
  )
);
revoke delete on public.memberships from authenticated;

create or replace function public.add_organization_member(
  p_organization_id uuid,
  p_user_id uuid,
  p_role public.member_role
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_actor_role public.member_role;
  v_membership_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  select m.role into v_actor_role
  from public.memberships m
  where m.organization_id = p_organization_id
    and m.user_id = (select auth.uid())
    and m.is_active;

  if v_actor_role is null or v_actor_role not in ('owner','admin') then
    raise exception 'Only owners and admins can add members' using errcode = '42501';
  end if;
  if p_user_id is null or p_role is null or p_role = 'owner' then
    raise exception 'Choose an existing account and a non-owner role' using errcode = '22023';
  end if;
  if v_actor_role = 'admin' and p_role = 'admin' then
    raise exception 'Admins cannot create another admin' using errcode = '42501';
  end if;

  insert into public.memberships(organization_id, user_id, role, is_active)
  values (p_organization_id, p_user_id, p_role, true)
  returning id into v_membership_id;

  return v_membership_id;
end;
$$;
revoke all on function public.add_organization_member(uuid, uuid, public.member_role) from public, anon;
grant execute on function public.add_organization_member(uuid, uuid, public.member_role) to authenticated;

create or replace function public.manage_organization_member(
  p_organization_id uuid,
  p_user_id uuid,
  p_role public.member_role,
  p_is_active boolean
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_actor_role public.member_role;
  v_target_role public.member_role;
  v_membership_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  select m.role into v_actor_role
  from public.memberships m
  where m.organization_id = p_organization_id
    and m.user_id = (select auth.uid())
    and m.is_active;

  if v_actor_role is null or v_actor_role not in ('owner','admin') then
    raise exception 'Only owners and admins can manage members' using errcode = '42501';
  end if;
  if p_user_id = (select auth.uid()) then
    raise exception 'You cannot change your own role or deactivate your own account' using errcode = '42501';
  end if;
  if p_role is null or p_role = 'owner' or p_is_active is null then
    raise exception 'Invalid membership settings' using errcode = '22023';
  end if;

  select m.role into v_target_role
  from public.memberships m
  where m.organization_id = p_organization_id
    and m.user_id = p_user_id
  for update;

  if not found then
    raise exception 'Member not found in this organisation' using errcode = 'P0002';
  end if;
  if v_target_role = 'owner' then
    raise exception 'Owner access requires a separate ownership transfer' using errcode = '42501';
  end if;
  if v_actor_role = 'admin' and (v_target_role = 'admin' or p_role = 'admin') then
    raise exception 'Admins cannot manage another admin' using errcode = '42501';
  end if;

  update public.memberships
  set role = p_role, is_active = p_is_active
  where organization_id = p_organization_id and user_id = p_user_id
  returning id into v_membership_id;

  return v_membership_id;
end;
$$;
revoke all on function public.manage_organization_member(uuid, uuid, public.member_role, boolean) from public, anon;
grant execute on function public.manage_organization_member(uuid, uuid, public.member_role, boolean) to authenticated;


-- Poultry is managed as a batch from placement (day 1) through slaughter.
create table if not exists public.poultry_batches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  farm_id uuid not null,
  batch_code text not null,
  production_type text not null check (production_type in ('broiler','layer','breeder','other')),
  breed text,
  placed_on date not null,
  initial_count integer not null check (initial_count > 0),
  source text,
  cost_per_bird numeric(12,2) check (cost_per_bird is null or cost_per_bird >= 0),
  status text not null default 'active' check (status in ('active','cancelled')),
  notes text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, batch_code),
  unique (id, organization_id),
  foreign key (farm_id, organization_id) references public.farms(id, organization_id)
);
create index if not exists poultry_batches_org_placed_idx
on public.poultry_batches(organization_id, placed_on desc);

create table if not exists public.poultry_batch_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  batch_id uuid not null,
  event_type text not null check (event_type in (
    'mortality','vaccination','treatment','feed','weight_sample',
    'transfer_out','transfer_in','slaughter','note'
  )),
  event_date date not null,
  quantity integer not null default 0 check (quantity >= 0),
  cost numeric(14,2) check (cost is null or cost >= 0),
  average_weight_kg numeric(10,2) check (average_weight_kg is null or average_weight_kg > 0),
  medicine text,
  dosage text,
  details jsonb not null default '{}'::jsonb,
  notes text,
  recorded_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  foreign key (batch_id, organization_id) references public.poultry_batches(id, organization_id),
  check (event_type not in ('mortality','slaughter','transfer_out','transfer_in') or quantity > 0),
  check (event_type <> 'weight_sample' or average_weight_kg is not null)
);
create index if not exists poultry_batch_events_batch_date_idx
on public.poultry_batch_events(organization_id, batch_id, event_date desc);

alter table public.poultry_batches enable row level security;
alter table public.poultry_batch_events enable row level security;

create policy "organisation members read poultry batches" on public.poultry_batches
for select to authenticated using (private.has_org_access(organization_id));
create policy "farm managers create poultry batches" on public.poultry_batches
for insert to authenticated with check (
  created_by = (select auth.uid())
  and private.has_org_access(organization_id, array['owner','admin','farm_manager']::public.member_role[])
);
create policy "farm managers update poultry batches" on public.poultry_batches
for update to authenticated
using (private.has_org_access(organization_id, array['owner','admin','farm_manager']::public.member_role[]))
with check (private.has_org_access(organization_id, array['owner','admin','farm_manager']::public.member_role[]));

create policy "organisation members read poultry events" on public.poultry_batch_events
for select to authenticated using (private.has_org_access(organization_id));
create policy "operational roles record poultry events" on public.poultry_batch_events
for insert to authenticated with check (
  recorded_by = (select auth.uid())
  and private.has_org_access(organization_id, array['owner','admin','farm_manager','worker']::public.member_role[])
);

revoke update, delete on public.poultry_batches from authenticated;
grant select, insert on public.poultry_batches to authenticated;
revoke insert, update, delete on public.poultry_batch_events from authenticated;
grant select on public.poultry_batch_events to authenticated;
drop policy if exists "farm managers update poultry batches" on public.poultry_batches;
drop policy if exists "operational roles record poultry events" on public.poultry_batch_events;

drop trigger if exists poultry_batches_updated_at on public.poultry_batches;
create trigger poultry_batches_updated_at before update on public.poultry_batches
for each row execute function public.set_updated_at();

drop trigger if exists audit_poultry_batches on public.poultry_batches;
create trigger audit_poultry_batches after insert or update on public.poultry_batches
for each row execute function private.write_audit_log();
drop trigger if exists audit_poultry_batch_events on public.poultry_batch_events;
create trigger audit_poultry_batch_events after insert on public.poultry_batch_events
for each row execute function private.write_audit_log();

create or replace function public.register_poultry_batch(
  p_organization_id uuid,
  p_farm_id uuid,
  p_batch_code text,
  p_production_type text,
  p_breed text,
  p_placed_on date,
  p_initial_count integer,
  p_source text default null,
  p_cost_per_bird numeric default null,
  p_notes text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_batch_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if not private.has_org_access(
    p_organization_id,
    array['owner','admin','farm_manager']::public.member_role[]
  ) then
    raise exception 'Only farm managers can register poultry batches' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_batch_code, ''))) not between 1 and 80 then
    raise exception 'Batch code must contain 1 to 80 characters' using errcode = '22023';
  end if;
  if p_production_type is null or p_production_type not in ('broiler','layer','breeder','other') then
    raise exception 'Choose a valid poultry production type' using errcode = '22023';
  end if;
  if p_placed_on is null or p_placed_on > current_date or p_initial_count is null or p_initial_count <= 0 then
    raise exception 'Placement date and a positive initial bird count are required' using errcode = '22023';
  end if;
  if p_cost_per_bird is not null and p_cost_per_bird < 0 then
    raise exception 'Cost per bird cannot be negative' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.farms f
    where f.id = p_farm_id and f.organization_id = p_organization_id and f.is_active
  ) then
    raise exception 'Select an active farm in this organisation' using errcode = '22023';
  end if;

  insert into public.poultry_batches(
    organization_id, farm_id, batch_code, production_type, breed,
    placed_on, initial_count, source, cost_per_bird, notes, created_by
  ) values (
    p_organization_id, p_farm_id, trim(p_batch_code), p_production_type,
    nullif(trim(p_breed), ''), p_placed_on, p_initial_count,
    nullif(trim(p_source), ''), p_cost_per_bird, nullif(trim(p_notes), ''),
    (select auth.uid())
  )
  returning id into v_batch_id;

  return v_batch_id;
end;
$$;
revoke all on function public.register_poultry_batch(uuid, uuid, text, text, text, date, integer, text, numeric, text) from public, anon;
grant execute on function public.register_poultry_batch(uuid, uuid, text, text, text, date, integer, text, numeric, text) to authenticated;

create or replace function private.record_poultry_batch_event(
  p_organization_id uuid,
  p_batch_id uuid,
  p_event_type text,
  p_event_date date,
  p_quantity integer default 0,
  p_cost numeric default null,
  p_average_weight_kg numeric default null,
  p_medicine text default null,
  p_dosage text default null,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_initial_count integer;
  v_status text;
  v_placed_on date;
  v_removed integer;
  v_added integer;
  v_live_count integer;
  v_event_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if not private.has_org_access(
    p_organization_id,
    array['owner','admin','farm_manager','worker']::public.member_role[]
  ) then
    raise exception 'You do not have permission to record poultry events' using errcode = '42501';
  end if;
  if p_event_type is null or p_event_type not in ('mortality','vaccination','treatment','feed','weight_sample','transfer_out','transfer_in','slaughter','note') then
    raise exception 'Invalid poultry event type' using errcode = '22023';
  end if;
  if p_event_date is null or p_quantity is null or p_quantity < 0 then
    raise exception 'Enter a valid event date and quantity' using errcode = '22023';
  end if;
  if p_cost is not null and p_cost < 0 then
    raise exception 'Event cost cannot be negative' using errcode = '22023';
  end if;
  if p_average_weight_kg is not null and p_average_weight_kg <= 0 then
    raise exception 'Average weight must be positive' using errcode = '22023';
  end if;
  if p_event_type in ('mortality','slaughter','transfer_out','transfer_in') and p_quantity <= 0 then
    raise exception 'This event requires a positive bird quantity' using errcode = '22023';
  end if;
  if p_event_type = 'weight_sample' and p_average_weight_kg is null then
    raise exception 'A weight sample requires an average weight' using errcode = '22023';
  end if;

  select b.initial_count, b.status, b.placed_on into v_initial_count, v_status, v_placed_on
  from public.poultry_batches b
  where b.id = p_batch_id and b.organization_id = p_organization_id
  for update;
  if not found then
    raise exception 'Poultry batch not found in this organisation' using errcode = 'P0002';
  end if;
  if p_event_date < v_placed_on then
    raise exception 'Event date cannot be before poultry placement' using errcode = '22023';
  end if;
  if v_status <> 'active' then
    raise exception 'This poultry batch is not active' using errcode = '22023';
  end if;

  select
    coalesce(sum(e.quantity) filter (where e.event_type in ('mortality','slaughter','transfer_out')), 0),
    coalesce(sum(e.quantity) filter (where e.event_type = 'transfer_in'), 0)
  into v_removed, v_added
  from public.poultry_batch_events e
  where e.batch_id = p_batch_id and e.organization_id = p_organization_id;

  v_live_count := v_initial_count - v_removed + v_added;
  if v_live_count <= 0 then
    raise exception 'This poultry batch has no remaining live birds' using errcode = '22023';
  end if;
  if p_event_type in ('mortality','slaughter','transfer_out') and p_quantity > v_live_count then
    raise exception 'Event quantity exceeds the current live bird count' using errcode = '22023';
  end if;

  insert into public.poultry_batch_events(
    organization_id, batch_id, event_type, event_date, quantity, cost,
    average_weight_kg, medicine, dosage, notes, recorded_by
  ) values (
    p_organization_id, p_batch_id, p_event_type, p_event_date, p_quantity, p_cost,
    p_average_weight_kg, nullif(trim(p_medicine), ''), nullif(trim(p_dosage), ''),
    nullif(trim(p_notes), ''), (select auth.uid())
  )
  returning id into v_event_id;

  return v_event_id;
end;
$$;
revoke all on function private.record_poultry_batch_event(uuid, uuid, text, date, integer, numeric, numeric, text, text, text) from public, anon;
grant execute on function private.record_poultry_batch_event(uuid, uuid, text, date, integer, numeric, numeric, text, text, text) to authenticated;

create or replace function public.record_poultry_batch_event(
  p_organization_id uuid,
  p_batch_id uuid,
  p_event_type text,
  p_event_date date,
  p_quantity integer default 0,
  p_cost numeric default null,
  p_average_weight_kg numeric default null,
  p_medicine text default null,
  p_dosage text default null,
  p_notes text default null
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.record_poultry_batch_event(
    p_organization_id, p_batch_id, p_event_type, p_event_date,
    p_quantity, p_cost, p_average_weight_kg, p_medicine, p_dosage, p_notes
  );
$$;
revoke all on function public.record_poultry_batch_event(uuid, uuid, text, date, integer, numeric, numeric, text, text, text) from public, anon;
grant execute on function public.record_poultry_batch_event(uuid, uuid, text, date, integer, numeric, numeric, text, text, text) to authenticated;

create or replace view public.poultry_batch_summary
with (security_invoker = true)
as
select
  b.id,
  b.organization_id,
  b.farm_id,
  b.batch_code,
  b.production_type,
  b.breed,
  b.placed_on,
  b.initial_count,
  b.source,
  b.cost_per_bird,
  case when b.status = 'cancelled' then 'cancelled'
       when b.initial_count
         - coalesce(sum(e.quantity) filter (where e.event_type in ('mortality','slaughter','transfer_out')), 0)
         + coalesce(sum(e.quantity) filter (where e.event_type = 'transfer_in'), 0) <= 0 then 'completed'
       else 'active' end as current_status,
  greatest(
    b.initial_count
      - coalesce(sum(e.quantity) filter (where e.event_type in ('mortality','slaughter','transfer_out')), 0)
      + coalesce(sum(e.quantity) filter (where e.event_type = 'transfer_in'), 0),
    0
  )::integer as live_count,
  coalesce(sum(e.quantity) filter (where e.event_type = 'mortality'), 0)::integer as mortality_count,
  coalesce(sum(e.quantity) filter (where e.event_type = 'slaughter'), 0)::integer as slaughter_count,
  coalesce(sum(e.cost) filter (where e.event_type = 'feed'), 0)::numeric(14,2) as feed_cost_total,
  (current_date - b.placed_on + 1)::integer as age_days
from public.poultry_batches b
left join public.poultry_batch_events e
  on e.batch_id = b.id and e.organization_id = b.organization_id
group by b.id;

create or replace view public.poultry_batch_event_timeline
with (security_invoker = true)
as
select
  e.id,
  e.organization_id,
  e.batch_id,
  b.batch_code,
  e.event_type,
  e.event_date,
  (e.event_date - b.placed_on + 1)::integer as day_number,
  e.quantity,
  e.cost,
  e.average_weight_kg,
  e.medicine,
  e.dosage,
  e.notes,
  e.recorded_by,
  e.created_at
from public.poultry_batch_events e
join public.poultry_batches b
  on b.id = e.batch_id and b.organization_id = e.organization_id;

grant select on public.poultry_batch_summary, public.poultry_batch_event_timeline to authenticated;


-- Least-privilege grants for all exposed tables and views created or hardened
-- in this migration. RLS controls rows; grants control which operations exist.
drop policy if exists "health roles write health records" on public.health_records;
create policy "health roles append health records" on public.health_records
for insert to authenticated
with check (private.has_org_access(
  organization_id,
  array['owner','admin','farm_manager','veterinarian']::public.member_role[]
));

drop policy if exists "workers write weights" on public.weight_records;
create policy "workers append weights" on public.weight_records
for insert to authenticated
with check (private.has_org_access(
  organization_id,
  array['owner','admin','farm_manager','worker']::public.member_role[]
));

revoke all on table
  public.organizations, public.memberships, public.farms, public.animals,
  public.animal_events, public.health_records, public.breeding_records,
  public.weight_records, public.finance_entries, public.audit_logs,
  public.profiles, public.animal_media, public.poultry_batches,
  public.poultry_batch_events
from anon;

revoke delete on table
  public.organizations, public.farms, public.animals, public.breeding_records
from authenticated;
revoke update, delete on table
  public.animal_events, public.health_records, public.weight_records,
  public.finance_entries
from authenticated;

grant select, insert, update on table public.organizations, public.farms, public.animals,
  public.breeding_records to authenticated;
grant select, insert on table public.memberships, public.animal_events,
  public.health_records, public.weight_records, public.finance_entries to authenticated;
grant select on table public.audit_logs, public.profiles to authenticated;
grant select, insert, delete on table public.animal_media to authenticated;
grant select, insert on table public.poultry_batches to authenticated;
grant select on table public.poultry_batch_events to authenticated;

revoke all on public.health_schedule, public.finance_monthly_summary,
  public.finance_annual_summary, public.poultry_batch_summary,
  public.poultry_batch_event_timeline from anon, authenticated;
grant select on public.health_schedule, public.finance_monthly_summary,
  public.finance_annual_summary, public.poultry_batch_summary,
  public.poultry_batch_event_timeline to authenticated;


-- Revoke any project-level default grants before restoring the precise
-- application permissions for profile, audit, media and poultry tables.
revoke all on table public.audit_logs, public.profiles, public.animal_media,
  public.poultry_batches, public.poultry_batch_events
from anon, authenticated;
grant select on table public.audit_logs, public.profiles to authenticated;
grant select, insert, delete on table public.animal_media to authenticated;
grant select, insert on table public.poultry_batches to authenticated;
grant select on table public.poultry_batch_events to authenticated;


-- Immutable identifiers and tenant ownership columns cannot be changed through
-- ordinary UPDATE statements. Only documented profile and lifecycle fields are writable.
revoke update on table public.organizations, public.memberships, public.farms,
  public.animals, public.breeding_records from authenticated;
grant update (name, legal_name, country_code, currency_code, updated_at)
  on public.organizations to authenticated;
grant update (role, is_active) on public.memberships to authenticated;
grant update (name, district, village, location_notes, is_active, updated_at)
  on public.farms to authenticated;
grant update (name, breed, sex, date_of_birth, notes, status, farm_id, updated_at)
  on public.animals to authenticated;
grant update (outcome, checked_at, notes) on public.breeding_records to authenticated;
