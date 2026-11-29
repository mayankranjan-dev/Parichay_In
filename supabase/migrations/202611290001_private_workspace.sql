begin;
create table if not exists public.workspace_entries (
  user_id uuid not null references auth.users(id) on delete cascade,
  entry_key text not null check (entry_key ~ '^parichay-in:(city|language|places:v1|journeys:v1|approved-plans:v1:[a-zA-Z0-9-]{1,80})$'),
  value text not null check (octet_length(value) <= 131072),
  primary key (user_id, entry_key)
);
alter table public.workspace_entries enable row level security;
alter table public.workspace_entries force row level security;
revoke all on public.workspace_entries from public, anon, authenticated;
grant select, insert, update, delete on public.workspace_entries to authenticated;
create policy "Users access their own entries" on public.workspace_entries
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
commit;
