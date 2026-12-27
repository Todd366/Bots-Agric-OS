-- Farm-scoped membership assignments.
-- Backwards-compatible rule: members without any farm assignments retain their
-- organisation-wide scope. Once a member receives assignments, operational
-- records are limited to those active farms. Owners/admins remain organisation-wide.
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
      or not exists (
        select 1 from public.farm_memberships fm
        where fm.organization_id = p_organization_id
          and fm.user_id = (select auth.uid())
          and fm.is_active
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
create policy "assigned members read farms"
on public.farms for select to authenticated
using (private.has_farm_access(organization_id, id));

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
