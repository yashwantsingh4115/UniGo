create table if not exists public.app_updates(id bigint generated always as identity primary key, version text not null, notes text, apk boolean not null default false, "createdAt" timestamptz default now());
alter table public.app_updates enable row level security;
drop policy if exists read_all on public.app_updates;
create policy read_all on public.app_updates for select to authenticated using(true);
drop policy if exists admin_add on public.app_updates;
create policy admin_add on public.app_updates for insert to authenticated with check(public.my_role()='admin');
grant select, insert on public.app_updates to authenticated;
notify pgrst, 'reload schema';
