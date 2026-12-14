begin;

create table if not exists public.finance_workspace (
  owner_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  revision integer not null default 0 check (revision >= 0)
);

alter table public.finance_workspace enable row level security;

revoke all on table public.finance_workspace from public, anon, authenticated;
grant select on table public.finance_workspace to authenticated;
grant update (data, revision) on table public.finance_workspace to authenticated;

drop policy if exists "Read own finance workspace" on public.finance_workspace;
create policy "Read own finance workspace" on public.finance_workspace
  for select to authenticated
  using (owner_id = (select auth.uid()));

drop policy if exists "Update own finance workspace" on public.finance_workspace;
create policy "Update own finance workspace" on public.finance_workspace
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

-- Replace the placeholder with your Supabase Auth user UUID before running.
insert into public.finance_workspace (owner_id, data)
values ('f37dfc07-b73e-42ef-8349-dd5e4e6a3cd0'::uuid, '{"people":[],"accounts":[],"payments":[],"transactions":[]}'::jsonb)
on conflict (owner_id) do nothing;

commit;
