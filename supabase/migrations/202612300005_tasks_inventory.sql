-- Farm tasks/reminders and stock (feed, medicine, supplies), scoped by farm.
create table public.farm_tasks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  farm_id uuid not null,
  title text not null check (char_length(trim(title)) between 2 and 160),
  due_on date not null,
  status text not null default 'open' check (status in ('open','done')),
  created_by uuid not null default auth.uid() references auth.users(id),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (farm_id, organization_id) references public.farms(id, organization_id)
);
create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  farm_id uuid not null,
  item text not null check (char_length(trim(item)) between 2 and 120),
  unit text not null check (char_length(trim(unit)) between 1 and 20),
  quantity numeric(12,2) not null check (quantity <> 0),
  notes text check (char_length(notes) <= 500),
  recorded_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  foreign key (farm_id, organization_id) references public.farms(id, organization_id)
);
create index farm_tasks_due_idx on public.farm_tasks (organization_id, status, due_on);
create index stock_movements_idx on public.stock_movements (organization_id, farm_id, item);

alter table public.farm_tasks enable row level security;
alter table public.stock_movements enable row level security;
revoke all on public.farm_tasks, public.stock_movements from anon, authenticated;
grant select, insert on public.farm_tasks, public.stock_movements to authenticated;
grant update (status, completed_at) on public.farm_tasks to authenticated;

create policy "farm members read tasks" on public.farm_tasks for select to authenticated
using (private.has_farm_access(organization_id, farm_id));
create policy "farm roles add tasks" on public.farm_tasks for insert to authenticated
with check (created_by = (select auth.uid()) and private.has_farm_access(organization_id, farm_id, array['owner','admin','farm_manager','veterinarian','worker']::public.member_role[]));
create policy "farm roles complete tasks" on public.farm_tasks for update to authenticated
using (private.has_farm_access(organization_id, farm_id, array['owner','admin','farm_manager','veterinarian','worker']::public.member_role[]))
with check (private.has_farm_access(organization_id, farm_id, array['owner','admin','farm_manager','veterinarian','worker']::public.member_role[]));

create policy "farm members read stock" on public.stock_movements for select to authenticated
using (private.has_farm_access(organization_id, farm_id));
create policy "farm roles record stock" on public.stock_movements for insert to authenticated
with check (recorded_by = (select auth.uid()) and private.has_farm_access(organization_id, farm_id, array['owner','admin','farm_manager','worker']::public.member_role[]));

create view public.stock_on_hand with (security_invoker = true) as
  select organization_id, farm_id, lower(trim(item)) as item, lower(trim(unit)) as unit, sum(quantity) as on_hand
  from public.stock_movements group by 1,2,3,4;
revoke all on public.stock_on_hand from anon, authenticated;
grant select on public.stock_on_hand to authenticated;

create trigger audit_farm_tasks after insert or update on public.farm_tasks
  for each row execute function private.write_audit_log();
create trigger audit_stock_movements after insert on public.stock_movements
  for each row execute function private.write_audit_log();
