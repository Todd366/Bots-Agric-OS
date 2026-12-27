-- Farm-scoped membership assignments.
-- New memberships are assigned-farm-only by default. Existing memberships are
-- backfilled to all-farms to preserve current access until deliberately assigned.
create table public.farm_memberships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  farm_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  assigned_by uuid references auth.users(id),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (organization_id, farm_id, user_id),
  foreign key (farm_id, organization_id) references public.farms(id, organization_id) on delete cascade
);

create index farm_memberships_user_scope_idx
  on public.farm_memberships (organization_id, user_id, farm_id)
  where is_active;

-- Fail closed for new memberships. Preserve existing access explicitly until an
-- administrator assigns a limited farm scope.
alter table public.memberships
  add column farm_access_mode text not null default 'assigned'
  check (farm_access_mode in ('assigned','all_farms'));
update public.memberships set farm_access_mode = 'all_farms';

create or replace function private.set_member_farm_scope_on_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.memberships
  set farm_access_mode = 'assigned'
  where organization_id = new.organization_id
    and user_id = new.user_id;
  return new;
end;
$$;

create trigger farm_assignment_sets_restricted_scope
after insert on public.farm_memberships
for each row execute function private.set_member_farm_scope_on_assignment();

grant update (farm_access_mode) on public.memberships to authenticated;

alter table public.farm_memberships enable row level security;

create or replace function private.has_farm_access(
  p_organization_id uuid,
  p_farm_id uuid,
  p_roles public.member_role[] default null
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    private.has_org_access(p_organization_id, p_roles)
    and (
      private.has_org_access(p_organization_id, array['owner','admin']::public.member_role[])
      or exists (
        select 1 from public.memberships m
        where m.organization_id = p_organization_id
          and m.user_id = (select auth.uid())
          and m.is_active
          and m.farm_access_mode = 'all_farms'
      )
      or exists (
        select 1 from public.farm_memberships fm
        where fm.organization_id = p_organization_id
          and fm.farm_id = p_farm_id
          and fm.user_id = (select auth.uid())
          and fm.is_active
      )
    );
$$;

create or replace function private.has_animal_farm_access(
  p_organization_id uuid,
  p_animal_id uuid,
  p_roles public.member_role[] default null
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.animals a
    where a.id = p_animal_id
      and a.organization_id = p_organization_id
      and private.has_farm_access(a.organization_id, a.farm_id, p_roles)
  );
$$;

create or replace function private.has_poultry_farm_access(
  p_organization_id uuid,
  p_batch_id uuid,
  p_roles public.member_role[] default null
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.poultry_batches b
    where b.id = p_batch_id
      and b.organization_id = p_organization_id
      and private.has_farm_access(b.organization_id, b.farm_id, p_roles)
  );
$$;

revoke all on function private.has_farm_access(uuid, uuid, public.member_role[]) from public, anon;
revoke all on function private.has_animal_farm_access(uuid, uuid, public.member_role[]) from public, anon;
revoke all on function private.has_poultry_farm_access(uuid, uuid, public.member_role[]) from public, anon;
grant execute on function private.has_farm_access(uuid, uuid, public.member_role[]) to authenticated;
grant execute on function private.has_animal_farm_access(uuid, uuid, public.member_role[]) to authenticated;
grant execute on function private.has_poultry_farm_access(uuid, uuid, public.member_role[]) to authenticated;

create policy "members read own farm assignments"
on public.farm_memberships for select to authenticated
using (
  user_id = (select auth.uid())
  or private.has_org_access(organization_id, array['owner','admin']::public.member_role[])
);

create policy "owners and admins manage farm assignments"
on public.farm_memberships for all to authenticated
using (private.has_org_access(organization_id, array['owner','admin']::public.member_role[]))
with check (
  private.has_org_access(organization_id, array['owner','admin']::public.member_role[])
  and exists (
    select 1 from public.memberships m
    where m.organization_id = farm_memberships.organization_id
      and m.user_id = farm_memberships.user_id
      and m.is_active
  )
);

grant select, insert, update, delete on public.farm_memberships to authenticated;
revoke all on public.farm_memberships from anon;

-- Farm directory visibility.
drop policy if exists "organisation members read farms" on public.farms;
drop policy if exists "farm managers write farms" on public.farms;
create policy "assigned members read farms"
on public.farms for select to authenticated
using (private.has_farm_access(organization_id, id));
create policy "owners and admins create farms"
on public.farms for insert to authenticated
with check (private.has_org_access(organization_id, array['owner','admin']::public.member_role[]));
create policy "assigned managers update farms"
on public.farms for update to authenticated
using (private.has_farm_access(organization_id, id, array['owner','admin','farm_manager']::public.member_role[]))
with check (private.has_farm_access(organization_id, id, array['owner','admin','farm_manager']::public.member_role[]));

-- Direct farm_id operational tables.
drop policy if exists "organisation members read animals" on public.animals;
create policy "assigned members read animals"
on public.animals for select to authenticated
using (private.has_farm_access(organization_id, farm_id));

drop policy if exists "operational roles write animals" on public.animals;
create policy "assigned operational roles write animals"
on public.animals for all to authenticated
using (private.has_farm_access(organization_id, farm_id, array['owner','admin','farm_manager','worker']::public.member_role[]))
with check (private.has_farm_access(organization_id, farm_id, array['owner','admin','farm_manager','worker']::public.member_role[]));

drop policy if exists "organisation members read breeding records" on public.breeding_records;
create policy "assigned members read breeding records"
on public.breeding_records for select to authenticated
using (private.has_farm_access(organization_id, farm_id));

drop policy if exists "managers write breeding records" on public.breeding_records;
create policy "assigned roles write breeding records"
on public.breeding_records for all to authenticated
using (private.has_farm_access(organization_id, farm_id, array['owner','admin','farm_manager','worker']::public.member_role[]))
with check (private.has_farm_access(organization_id, farm_id, array['owner','admin','farm_manager','worker']::public.member_role[]));

drop policy if exists "finance roles read entries" on public.finance_entries;
create policy "assigned finance roles read entries"
on public.finance_entries for select to authenticated
using (private.has_farm_access(organization_id, farm_id, array['owner','admin','farm_manager','finance']::public.member_role[]));

drop policy if exists "finance roles write entries" on public.finance_entries;
create policy "assigned finance roles write entries"
on public.finance_entries for all to authenticated
using (private.has_farm_access(organization_id, farm_id, array['owner','admin','farm_manager','finance']::public.member_role[]))
with check (private.has_farm_access(organization_id, farm_id, array['owner','admin','farm_manager','finance']::public.member_role[]));

-- Animal-linked tables inherit the animal's current farm scope.
drop policy if exists "organisation members read animal events" on public.animal_events;
create policy "assigned members read animal events"
on public.animal_events for select to authenticated
using (private.has_animal_farm_access(organization_id, animal_id));

drop policy if exists "operational roles write animal events" on public.animal_events;
create policy "assigned operational roles write animal events"
on public.animal_events for all to authenticated
using (private.has_animal_farm_access(organization_id, animal_id, array['owner','admin','farm_manager','worker']::public.member_role[]))
with check (private.has_animal_farm_access(organization_id, animal_id, array['owner','admin','farm_manager','worker']::public.member_role[]));

drop policy if exists "organisation members read health records" on public.health_records;
create policy "assigned members read health records"
on public.health_records for select to authenticated
using (private.has_animal_farm_access(organization_id, animal_id));

drop policy if exists "health roles append health records" on public.health_records;
create policy "assigned health roles append records"
on public.health_records for insert to authenticated
with check (private.has_animal_farm_access(organization_id, animal_id, array['owner','admin','farm_manager','veterinarian']::public.member_role[]));

drop policy if exists "organisation members read weights" on public.weight_records;
create policy "assigned members read weights"
on public.weight_records for select to authenticated
using (private.has_animal_farm_access(organization_id, animal_id));

drop policy if exists "workers append weights" on public.weight_records;
create policy "assigned workers append weights"
on public.weight_records for insert to authenticated
with check (private.has_animal_farm_access(organization_id, animal_id, array['owner','admin','farm_manager','worker']::public.member_role[]));

-- Poultry records inherit the batch's farm scope.
drop policy if exists "organisation members read poultry batches" on public.poultry_batches;
drop policy if exists "farm managers create poultry batches" on public.poultry_batches;
drop policy if exists "farm managers update poultry batches" on public.poultry_batches;
create policy "assigned members read poultry batches"
on public.poultry_batches for select to authenticated
using (private.has_farm_access(organization_id, farm_id));

drop policy if exists "farm roles create poultry batches" on public.poultry_batches;
create policy "assigned roles create poultry batches"
on public.poultry_batches for insert to authenticated
with check (private.has_farm_access(organization_id, farm_id, array['owner','admin','farm_manager','worker']::public.member_role[]));
create policy "assigned managers update poultry batches"
on public.poultry_batches for update to authenticated
using (private.has_farm_access(organization_id, farm_id, array['owner','admin','farm_manager']::public.member_role[]))
with check (private.has_farm_access(organization_id, farm_id, array['owner','admin','farm_manager']::public.member_role[]));

drop policy if exists "organisation members read poultry events" on public.poultry_batch_events;
drop policy if exists "operational roles record poultry events" on public.poultry_batch_events;
create policy "assigned members read poultry events"
on public.poultry_batch_events for select to authenticated
using (private.has_poultry_farm_access(organization_id, batch_id));

-- Event insertion remains through the validated security-definer workflow.


-- Animal media metadata follows the farm of its linked animal.
drop policy if exists "organisation members read animal media" on public.animal_media;
drop policy if exists "operational roles add animal media" on public.animal_media;
drop policy if exists "uploader or farm manager deletes animal media" on public.animal_media;
create policy "assigned members read animal media"
on public.animal_media for select to authenticated
using (private.has_animal_farm_access(organization_id, animal_id));
create policy "assigned roles add animal media"
on public.animal_media for insert to authenticated
with check (
  uploaded_by = (select auth.uid())
  and private.has_animal_farm_access(organization_id, animal_id, array['owner','admin','farm_manager','veterinarian','worker']::public.member_role[])
);
create policy "assigned uploader or managers delete animal media"
on public.animal_media for delete to authenticated
using (
  private.has_animal_farm_access(organization_id, animal_id, array['owner','admin','farm_manager']::public.member_role[])
  or (uploaded_by = (select auth.uid()) and private.has_animal_farm_access(organization_id, animal_id))
);

-- Raw object access must follow the linked animal's farm, not just its organisation.
-- Paths for animal-media are: <organisation UUID>/<animal UUID>/<opaque filename>.
-- The other private buckets remain inaccessible until their own farm-linked
-- metadata tables and upload workflows are introduced.
drop policy if exists "organisation members read private farm files" on storage.objects;
drop policy if exists "farm roles upload private farm files" on storage.objects;
drop policy if exists "farm roles update private farm files" on storage.objects;
drop policy if exists "farm admins delete private farm files" on storage.objects;

create policy "assigned members read animal media objects"
on storage.objects for select to authenticated
using (
  bucket_id = 'animal-media'
  and array_length(storage.foldername(name), 1) >= 3
  and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
-- The validated poultry event RPC must enforce the same farm assignment as table reads.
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
  if not private.has_poultry_farm_access(
    p_organization_id,
    p_batch_id,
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

  and (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
-- The validated poultry event RPC must enforce the same farm assignment as table reads.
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
  if not private.has_poultry_farm_access(
    p_organization_id,
    p_batch_id,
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

  and private.has_animal_farm_access(
    case when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then ((storage.foldername(name))[1])::uuid else null end,
    case when (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then ((storage.foldername(name))[2])::uuid else null end
  )
);

create policy "assigned roles upload animal media objects"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'animal-media'
  and array_length(storage.foldername(name), 1) >= 3
  and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
-- The validated poultry event RPC must enforce the same farm assignment as table reads.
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
  if not private.has_poultry_farm_access(
    p_organization_id,
    p_batch_id,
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

  and (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
-- The validated poultry event RPC must enforce the same farm assignment as table reads.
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
  if not private.has_poultry_farm_access(
    p_organization_id,
    p_batch_id,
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

  and private.has_animal_farm_access(
    case when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then ((storage.foldername(name))[1])::uuid else null end,
    case when (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then ((storage.foldername(name))[2])::uuid else null end,
    array['owner','admin','farm_manager','veterinarian','worker']::public.member_role[]
  )
);

create policy "assigned roles update animal media objects"
on storage.objects for update to authenticated
using (
  bucket_id = 'animal-media'
  and array_length(storage.foldername(name), 1) >= 3
  and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
-- The validated poultry event RPC must enforce the same farm assignment as table reads.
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
  if not private.has_poultry_farm_access(
    p_organization_id,
    p_batch_id,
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

  and (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
-- The validated poultry event RPC must enforce the same farm assignment as table reads.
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
  if not private.has_poultry_farm_access(
    p_organization_id,
    p_batch_id,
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

  and private.has_animal_farm_access(
    case when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then ((storage.foldername(name))[1])::uuid else null end,
    case when (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then ((storage.foldername(name))[2])::uuid else null end,
    array['owner','admin','farm_manager','veterinarian','worker']::public.member_role[]
  )
)
with check (
  bucket_id = 'animal-media'
  and array_length(storage.foldername(name), 1) >= 3
  and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
-- The validated poultry event RPC must enforce the same farm assignment as table reads.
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
  if not private.has_poultry_farm_access(
    p_organization_id,
    p_batch_id,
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

  and (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
-- The validated poultry event RPC must enforce the same farm assignment as table reads.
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
  if not private.has_poultry_farm_access(
    p_organization_id,
    p_batch_id,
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

  and private.has_animal_farm_access(
    case when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then ((storage.foldername(name))[1])::uuid else null end,
    case when (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then ((storage.foldername(name))[2])::uuid else null end,
    array['owner','admin','farm_manager','veterinarian','worker']::public.member_role[]
  )
);

create policy "assigned managers delete animal media objects"
on storage.objects for delete to authenticated
using (
  bucket_id = 'animal-media'
  and array_length(storage.foldername(name), 1) >= 3
  and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
-- The validated poultry event RPC must enforce the same farm assignment as table reads.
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
  if not private.has_poultry_farm_access(
    p_organization_id,
    p_batch_id,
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

  and (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
-- The validated poultry event RPC must enforce the same farm assignment as table reads.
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
  if not private.has_poultry_farm_access(
    p_organization_id,
    p_batch_id,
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

  and private.has_animal_farm_access(
    case when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then ((storage.foldername(name))[1])::uuid else null end,
    case when (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then ((storage.foldername(name))[2])::uuid else null end,
    array['owner','admin','farm_manager','veterinarian','worker']::public.member_role[]
  )
);

-- The validated poultry event RPC must enforce the same farm assignment as table reads.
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
  if not private.has_poultry_farm_access(
    p_organization_id,
    p_batch_id,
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
