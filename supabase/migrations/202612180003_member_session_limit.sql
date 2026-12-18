begin;
-- Check the original session creation time, even after a token refresh.
create schema if not exists khushi_private;
revoke all on schema khushi_private from public, anon;
grant usage on schema khushi_private to authenticated;

create or replace function khushi_private.current_member_session()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from auth.sessions s
    where s.id = (auth.jwt()->>'session_id')::uuid
      and s.user_id = auth.uid()
      and s.created_at > now() - interval '30 days'
  );
$$;
revoke all on function khushi_private.current_member_session() from public, anon;
grant execute on function khushi_private.current_member_session() to authenticated;
drop policy if exists member_session_limit on public.club_members;
create policy member_session_limit on public.club_members as restrictive
  for all to authenticated
  using ((select khushi_private.current_member_session()))
  with check ((select khushi_private.current_member_session()));
commit;
