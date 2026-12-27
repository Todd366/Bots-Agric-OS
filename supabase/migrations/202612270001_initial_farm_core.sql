-- Bots Agric OS: multi-organisation farm core.
-- Apply to a dedicated Supabase project after reviewing the schema and access model.
create extension if not exists pgcrypto;

create type public.member_role as enum ('owner', 'admin', 'farm_manager', 'veterinarian', 'worker', 'finance', 'viewer');
create type public.animal_status as enum ('active', 'sold', 'transferred', 'deceased', 'slaughtered', 'missing');
create type public.animal_sex as enum ('male', 'female', 'unknown');
create type public.animal_event_type as enum ('birth', 'purchase', 'sale', 'transfer_in', 'transfer_out', 'death', 'slaughter', 'status_change', 'note');
create type public.finance_type as enum ('income', 'expense');

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 160),
  legal_name text,
  country_code text not null default 'BW',
  currency_code text not null default 'BWP',
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.member_role not null default 'viewer',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (organization_id, user_id)
);
create index memberships_user_org_idx on public.memberships(user_id, organization_id) where is_active;

create table public.farms (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  district text,
  village text,
  location_notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, name),
  unique (id, organization_id)
);

create table public.animals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  farm_id uuid not null,
  tag_number text not null,
  name text,
  species text not null,
  breed text,
  sex public.animal_sex not null default 'unknown',
  date_of_birth date,
  acquired_at date,
  acquisition_price numeric(14,2) check (acquisition_price is null or acquisition_price >= 0),
  status public.animal_status not null default 'active',
  mother_id uuid,
  father_id uuid,
  notes text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (farm_id, tag_number),
  unique (id, organization_id),
  foreign key (farm_id, organization_id) references public.farms(id, organization_id),
  foreign key (mother_id, organization_id) references public.animals(id, organization_id),
  foreign key (father_id, organization_id) references public.animals(id, organization_id),
  check (mother_id is null or mother_id <> id),
  check (father_id is null or father_id <> id)
);
create index animals_org_farm_status_idx on public.animals(organization_id, farm_id, status);
create index animals_parentage_idx on public.animals(mother_id, father_id);

create table public.animal_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  animal_id uuid not null,
  event_type public.animal_event_type not null,
  occurred_at timestamptz not null,
  details jsonb not null default '{}'::jsonb,
  notes text,
  recorded_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  foreign key (animal_id, organization_id) references public.animals(id, organization_id)
);
create index animal_events_animal_date_idx on public.animal_events(animal_id, occurred_at desc);

create table public.health_records (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  animal_id uuid not null references public.animals(id),
  record_type text not null check (record_type in ('vaccination', 'treatment', 'checkup', 'illness', 'injury', 'other')),
  treatment_name text,
  medicine text,
  dosage text,
  administered_at timestamptz not null,
  next_due_at timestamptz,
  administered_by uuid references auth.users(id),
  veterinarian text,
  notes text,
  created_at timestamptz not null default now(),
  foreign key (animal_id, organization_id) references public.animals(id, organization_id)
);
create index health_due_idx on public.health_records(organization_id, next_due_at) where next_due_at is not null;

create table public.breeding_records (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  farm_id uuid not null references public.farms(id),
  female_animal_id uuid not null,
  male_animal_id uuid,
  breeding_date date not null,
  expected_check_date date,
  expected_birth_date date,
  checked_at date,
  outcome text check (outcome in ('pending', 'confirmed_pregnant', 'not_pregnant', 'birth', 'unsuccessful', 'unknown')),
  notes text,
  recorded_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  foreign key (farm_id, organization_id) references public.farms(id, organization_id),
  foreign key (female_animal_id, organization_id) references public.animals(id, organization_id),
  foreign key (male_animal_id, organization_id) references public.animals(id, organization_id)
);

create table public.weight_records (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  animal_id uuid not null references public.animals(id),
  measured_at date not null,
  weight_kg numeric(10,2) not null check (weight_kg > 0),
  body_condition_score numeric(3,1),
  notes text,
  recorded_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique (animal_id, measured_at),
  foreign key (animal_id, organization_id) references public.animals(id, organization_id)
);
create index weight_records_animal_date_idx on public.weight_records(animal_id, measured_at);

create table public.finance_entries (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  farm_id uuid not null references public.farms(id),
  entry_type public.finance_type not null,
  category text not null,
  description text not null,
  amount numeric(14,2) not null check (amount > 0),
  currency_code text not null default 'BWP',
  occurred_on date not null,
  reference text,
  recorded_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  foreign key (farm_id, organization_id) references public.farms(id, organization_id)
);
create index finance_org_date_idx on public.finance_entries(organization_id, occurred_on desc);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  actor_id uuid references auth.users(id),
  action text not null,
  table_name text not null,
  record_id text,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_org_created_idx on public.audit_logs(organization_id, created_at desc);

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
create trigger organizations_updated_at before update on public.organizations for each row execute function public.set_updated_at();
create trigger farms_updated_at before update on public.farms for each row execute function public.set_updated_at();
create trigger animals_updated_at before update on public.animals for each row execute function public.set_updated_at();

-- Every exposed table is protected. Membership checks are scoped to the signed-in user.
alter table public.organizations enable row level security;
alter table public.memberships enable row level security;
alter table public.farms enable row level security;
alter table public.animals enable row level security;
alter table public.animal_events enable row level security;
alter table public.health_records enable row level security;
alter table public.breeding_records enable row level security;
alter table public.weight_records enable row level security;
alter table public.finance_entries enable row level security;
alter table public.audit_logs enable row level security;

create policy "members read their organizations" on public.organizations for select to authenticated
using (exists (select 1 from public.memberships m where m.organization_id = id and m.user_id = (select auth.uid()) and m.is_active));
create policy "owners create organizations" on public.organizations for insert to authenticated
with check (created_by = (select auth.uid()));
create policy "admins update organizations" on public.organizations for update to authenticated
using (exists (select 1 from public.memberships m where m.organization_id = id and m.user_id = (select auth.uid()) and m.is_active and m.role in ('owner','admin')))
with check (exists (select 1 from public.memberships m where m.organization_id = id and m.user_id = (select auth.uid()) and m.is_active and m.role in ('owner','admin')));

create policy "members read memberships" on public.memberships for select to authenticated
using (exists (select 1 from public.memberships mine where mine.organization_id = memberships.organization_id and mine.user_id = (select auth.uid()) and mine.is_active));
create policy "owners admins manage memberships" on public.memberships for all to authenticated
using (exists (select 1 from public.memberships mine where mine.organization_id = memberships.organization_id and mine.user_id = (select auth.uid()) and mine.is_active and mine.role in ('owner','admin')))
with check (
  exists (
    select 1 from public.memberships mine
    where mine.organization_id = memberships.organization_id and mine.user_id = (select auth.uid())
      and mine.is_active
      and (
        mine.role = 'owner'
        or (mine.role = 'admin' and memberships.role not in ('owner','admin'))
      )
  )
);
create policy "organisation creator claims owner membership" on public.memberships for insert to authenticated
with check (
  user_id = (select auth.uid())
  and role = 'owner'
  and exists (select 1 from public.organizations o where o.id = organization_id and o.created_by = (select auth.uid()))
);

-- Farm and record policies use organization membership; privileged write rules are refined per workflow.
do $$
declare t text;
begin
  foreach t in array array['farms','animals','animal_events','health_records','breeding_records','weight_records','finance_entries'] loop
    execute format('create policy %I on public.%I for select to authenticated using (exists (select 1 from public.memberships m where m.organization_id = %I.organization_id and m.user_id = (select auth.uid()) and m.is_active))', t || '_member_read', t, t);
  end loop;
end $$;

create policy "farm managers write farms" on public.farms for all to authenticated
using (exists (select 1 from public.memberships m where m.organization_id = farms.organization_id and m.user_id = (select auth.uid()) and m.is_active and m.role in ('owner','admin','farm_manager')))
with check (exists (select 1 from public.memberships m where m.organization_id = farms.organization_id and m.user_id = (select auth.uid()) and m.is_active and m.role in ('owner','admin','farm_manager')));

create policy "operational roles write animals" on public.animals for all to authenticated
using (exists (select 1 from public.memberships m where m.organization_id = animals.organization_id and m.user_id = (select auth.uid()) and m.is_active and m.role in ('owner','admin','farm_manager','worker')))
with check (exists (select 1 from public.memberships m where m.organization_id = animals.organization_id and m.user_id = (select auth.uid()) and m.is_active and m.role in ('owner','admin','farm_manager','worker')));

create policy "operational roles write animal events" on public.animal_events for all to authenticated
using (exists (select 1 from public.memberships m where m.organization_id = animal_events.organization_id and m.user_id = (select auth.uid()) and m.is_active and m.role in ('owner','admin','farm_manager','worker')))
with check (exists (select 1 from public.memberships m where m.organization_id = animal_events.organization_id and m.user_id = (select auth.uid()) and m.is_active and m.role in ('owner','admin','farm_manager','worker')));

create policy "health roles write health records" on public.health_records for all to authenticated
using (exists (select 1 from public.memberships m where m.organization_id = health_records.organization_id and m.user_id = (select auth.uid()) and m.is_active and m.role in ('owner','admin','farm_manager','veterinarian')))
with check (exists (select 1 from public.memberships m where m.organization_id = health_records.organization_id and m.user_id = (select auth.uid()) and m.is_active and m.role in ('owner','admin','farm_manager','veterinarian')));

create policy "managers write breeding records" on public.breeding_records for all to authenticated
using (exists (select 1 from public.memberships m where m.organization_id = breeding_records.organization_id and m.user_id = (select auth.uid()) and m.is_active and m.role in ('owner','admin','farm_manager','worker')))
with check (exists (select 1 from public.memberships m where m.organization_id = breeding_records.organization_id and m.user_id = (select auth.uid()) and m.is_active and m.role in ('owner','admin','farm_manager','worker')));

create policy "workers write weights" on public.weight_records for all to authenticated
using (exists (select 1 from public.memberships m where m.organization_id = weight_records.organization_id and m.user_id = (select auth.uid()) and m.is_active and m.role in ('owner','admin','farm_manager','worker')))
with check (exists (select 1 from public.memberships m where m.organization_id = weight_records.organization_id and m.user_id = (select auth.uid()) and m.is_active and m.role in ('owner','admin','farm_manager','worker')));

create policy "finance roles write entries" on public.finance_entries for all to authenticated
using (exists (select 1 from public.memberships m where m.organization_id = finance_entries.organization_id and m.user_id = (select auth.uid()) and m.is_active and m.role in ('owner','admin','farm_manager','finance')))
with check (exists (select 1 from public.memberships m where m.organization_id = finance_entries.organization_id and m.user_id = (select auth.uid()) and m.is_active and m.role in ('owner','admin','farm_manager','finance')));

-- Audit records are readable by admins; append-only writes will be performed by trusted server-side workflows.
create policy "admins read audit logs" on public.audit_logs for select to authenticated
using (exists (select 1 from public.memberships m where m.organization_id = audit_logs.organization_id and m.user_id = (select auth.uid()) and m.is_active and m.role in ('owner','admin')));
