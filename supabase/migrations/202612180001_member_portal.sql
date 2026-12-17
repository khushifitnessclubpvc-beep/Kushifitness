begin;
create table public.club_members (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  member_number bigint generated always as identity (start with 10001) unique not null,
  email text not null default (auth.jwt()->>'email'),
  full_name text not null default '' check (length(full_name)<=100),
  portal_state jsonb not null default '{"visits":[],"foods":{},"plans":{}}'
    check(jsonb_typeof(portal_state)='object' and octet_length(portal_state::text)<=2000000),
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.club_members enable row level security;
revoke all on public.club_members from public,anon,authenticated;
grant select,insert(full_name),update(full_name,portal_state) on public.club_members to authenticated;
create policy read_self on public.club_members for select to authenticated using ((select auth.uid())=user_id);
create policy join_self on public.club_members for insert to authenticated with check ((select auth.uid())=user_id);
create policy edit_self on public.club_members for update to authenticated
  using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create function public.version_club_member() returns trigger language plpgsql set search_path='' as $$
begin
  new.updated_at=now();
  new.version=old.version+1;
  new.email=coalesce(auth.jwt()->>'email',old.email);
  return new;
end;
$$;
create trigger club_member_change before update on public.club_members
 for each row execute function public.version_club_member();
commit;
