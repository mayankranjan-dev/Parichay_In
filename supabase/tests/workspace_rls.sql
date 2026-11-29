-- Run after the migration in an isolated PostgreSQL/Supabase test database.
begin;
insert into auth.users(id) values
 ('11111111-1111-4111-8111-111111111111'),
 ('22222222-2222-4222-8222-222222222222');
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
insert into public.workspace_entries values ('11111111-1111-4111-8111-111111111111','parichay-in:city','Pune');
do $$
begin
  begin
    insert into public.workspace_entries values ('22222222-2222-4222-8222-222222222222','parichay-in:city','Pune');
    raise exception 'Cross-account insert unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $$
declare affected integer;
begin
  if exists(select 1 from public.workspace_entries) then
    raise exception 'Cross-account read unexpectedly succeeded';
  end if;
  update public.workspace_entries set value='Delhi';
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Cross-account update unexpectedly succeeded'; end if;
  delete from public.workspace_entries;
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Cross-account delete unexpectedly succeeded'; end if;
end $$;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
update public.workspace_entries set value='Mumbai';
do $$ begin
  if (select value from public.workspace_entries) is distinct from 'Mumbai' then raise exception 'Owner update failed'; end if;
end $$;
delete from public.workspace_entries;
reset role;
set local role anon;
do $$ begin
  begin
    perform 1 from public.workspace_entries;
    raise exception 'Anonymous read unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;
