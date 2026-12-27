-- Access-class and ownership invariants.
-- This migration is additive: it tightens Storage policy by bucket and protects
-- the final active owner from direct table mutations. It does not change live data.

-- Financial evidence is a distinct data class. Organisation membership alone is
-- not sufficient authority to read it.
drop policy if exists "organisation members read private farm files" on storage.objects;
create policy "organisation members read operational farm files"
on storage.objects for select to authenticated
using (
  bucket_id in ('animal-media','farm-documents')
  and private.has_org_access(((storage.foldername(name))[1])::uuid)
);
create policy "finance roles read financial evidence"
on storage.objects for select to authenticated
using (
  bucket_id = 'financial-evidence'
  and private.has_org_access(
    ((storage.foldername(name))[1])::uuid,
    array['owner','admin','farm_manager','finance']::public.member_role[]
  )
);

-- Operational media can be written by the roles that record animal/farm activity.
drop policy if exists "farm roles upload private farm files" on storage.objects;
drop policy if exists "farm roles update private farm files" on storage.objects;
drop policy if exists "farm admins delete private farm files" on storage.objects;

create policy "operational roles upload animal media"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'animal-media'
  and private.has_org_access(
    ((storage.foldername(name))[1])::uuid,
    array['owner','admin','farm_manager','veterinarian','worker']::public.member_role[]
  )
);
create policy "operational roles update animal media"
on storage.objects for update to authenticated
using (
  bucket_id = 'animal-media'
  and private.has_org_access(
    ((storage.foldername(name))[1])::uuid,
    array['owner','admin','farm_manager','veterinarian','worker']::public.member_role[]
  )
)
with check (
  bucket_id = 'animal-media'
  and private.has_org_access(
    ((storage.foldername(name))[1])::uuid,
    array['owner','admin','farm_manager','veterinarian','worker']::public.member_role[]
  )
);

-- General farm documents remain organisation-visible for now. Their final role
-- matrix is a client decision; write access is limited to non-viewer members.
create policy "organisation roles upload farm documents"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'farm-documents'
  and private.has_org_access(
    ((storage.foldername(name))[1])::uuid,
    array['owner','admin','farm_manager','veterinarian','worker','finance']::public.member_role[]
  )
);
create policy "organisation roles update farm documents"
on storage.objects for update to authenticated
using (
  bucket_id = 'farm-documents'
  and private.has_org_access(
    ((storage.foldername(name))[1])::uuid,
    array['owner','admin','farm_manager','veterinarian','worker','finance']::public.member_role[]
  )
)
with check (
  bucket_id = 'farm-documents'
  and private.has_org_access(
    ((storage.foldername(name))[1])::uuid,
    array['owner','admin','farm_manager','veterinarian','worker','finance']::public.member_role[]
  )
);

-- Financial evidence is append-only for authenticated users. Corrections should
-- create a new object/reference; no authenticated UPDATE or DELETE policy is added.
create policy "finance roles upload financial evidence"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'financial-evidence'
  and private.has_org_access(
    ((storage.foldername(name))[1])::uuid,
    array['owner','admin','farm_manager','finance']::public.member_role[]
  )
);

create policy "farm managers delete operational files"
on storage.objects for delete to authenticated
using (
  bucket_id in ('animal-media','farm-documents')
  and private.has_org_access(
    ((storage.foldername(name))[1])::uuid,
    array['owner','admin','farm_manager']::public.member_role[]
  )
);

-- Keep at least one active owner in every organisation. Lock the parent
-- organisation row before counting owners so concurrent removals serialize.
create or replace function private.guard_membership_owner_invariant()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_other_active_owners integer;
  v_removes_active_owner boolean := false;
begin
  if tg_op = 'UPDATE' then
    if new.organization_id is distinct from old.organization_id
      or new.user_id is distinct from old.user_id then
      raise exception 'Membership identity cannot be reassigned' using errcode = '42501';
    end if;
  end if;

  if old.role = 'owner' and old.is_active then
    if tg_op = 'DELETE' then
      v_removes_active_owner := true;
    else
      v_removes_active_owner :=
        new.role is distinct from 'owner'::public.member_role
        or new.is_active is distinct from true;
    end if;
  end if;

  if v_removes_active_owner then
    if not private.has_org_access(
      old.organization_id,
      array['owner']::public.member_role[]
    ) then
      raise exception 'Only an active owner may modify an owner membership' using errcode = '42501';
    end if;

    perform 1
    from public.organizations o
    where o.id = old.organization_id
    for update;

    select count(*)::integer
      into v_other_active_owners
    from public.memberships m
    where m.organization_id = old.organization_id
      and m.user_id <> old.user_id
      and m.role = 'owner'
      and m.is_active;

    if v_other_active_owners < 1 then
      raise exception 'An organisation must retain at least one active owner' using errcode = '42501';
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;
revoke all on function private.guard_membership_owner_invariant() from public, anon, authenticated;

-- Allow membership DELETE statements to reach the RLS policy and owner guard.
-- The trigger blocks removal of the final active owner; RLS controls who may delete other rows.
grant delete on table public.memberships to authenticated;

drop trigger if exists memberships_owner_invariant on public.memberships;
create trigger memberships_owner_invariant
before update or delete on public.memberships
for each row execute function private.guard_membership_owner_invariant();
