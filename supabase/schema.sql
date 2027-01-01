create table profiles(_id uuid primary key references auth.users on delete cascade, username text unique not null, name text, role text not null default 'student' check(role in('admin','driver','student')), email text, phone text, "firstLogin" boolean default true, "assignedBusId" uuid);
create table routes(_id uuid primary key default gen_random_uuid(), name text not null, geojson jsonb, stops jsonb not null default '[]', "createdAt" timestamptz default now());
create table stops(_id uuid primary key default gen_random_uuid(), route uuid not null references routes on delete cascade, name text not null, latitude float8 not null, longitude float8 not null, sequence int not null, "averageTravelMinutes" int default 2, unique(route,sequence));
create table buses(_id uuid primary key default gen_random_uuid(), name text not null, "numberPlate" text unique not null, capacity int default 40, driver uuid references profiles on delete set null, route uuid references routes on delete set null, "isActive" boolean default true);
create table assignments(_id uuid primary key default gen_random_uuid(), student uuid not null unique references profiles on delete cascade, bus uuid not null references buses on delete cascade, stop uuid references stops on delete set null);
create table trips(_id uuid primary key default gen_random_uuid(), bus uuid not null references buses on delete cascade, driver uuid not null references profiles, route uuid not null references routes on delete cascade, status text not null default 'ONGOING' check(status in('ONGOING','COMPLETED')), "startedAt" timestamptz default now(), "endedAt" timestamptz, "lastLocation" jsonb);
create unique index one_live_trip on trips(bus) where status='ONGOING';

create function my_role() returns text language sql stable security definer set search_path=public as $$ select role from profiles where _id=auth.uid() $$;
create function new_user() returns trigger language plpgsql security definer set search_path=public as $$ begin
 insert into profiles(_id,username,name) values(new.id,split_part(new.email,'@',1),split_part(new.email,'@',1)); return new; end $$;
create trigger on_new_user after insert on auth.users for each row execute function new_user();
create function sync_stops() returns trigger language plpgsql security definer set search_path=public as $$ begin
 delete from stops where route=new._id and sequence not in(select (s->>'seq')::int from jsonb_array_elements(new.stops) s);
 insert into stops(route,name,latitude,longitude,sequence) select new._id,s->>'name',(s->>'lat')::float8,(s->>'lng')::float8,(s->>'seq')::int from jsonb_array_elements(new.stops) s
 on conflict(route,sequence) do update set name=excluded.name,latitude=excluded.latitude,longitude=excluded.longitude; return new; end $$;
create trigger route_stops after insert or update of stops on routes for each row execute function sync_stops();
create function sync_driver() returns trigger language plpgsql security definer set search_path=public as $$ begin
 if tg_op<>'INSERT' then update profiles set "assignedBusId"=null where "assignedBusId"=old._id; end if;
 if tg_op<>'DELETE' then update profiles set "assignedBusId"=new._id where _id=new.driver; end if; return null; end $$;
create trigger bus_driver after insert or update or delete on buses for each row execute function sync_driver();

do $$ declare t text; begin foreach t in array array['profiles','routes','stops','buses','assignments','trips'] loop
 execute format('alter table %I enable row level security',t);
 execute format('create policy admin_all on %I for all to authenticated using(my_role()=''admin'') with check(my_role()=''admin'')',t);
end loop; end $$;
create policy read on routes for select to authenticated using(true);
create policy read on stops for select to authenticated using(true);
create policy read on buses for select to authenticated using(true);
create policy own_read on profiles for select to authenticated using(_id=auth.uid());
create policy own_update on profiles for update to authenticated using(_id=auth.uid());
revoke update on profiles from authenticated;
grant update(name,email,phone,"firstLogin") on profiles to authenticated;
create policy own on assignments for all to authenticated using(student=auth.uid()) with check(student=auth.uid());
create policy driver_trips on trips for all to authenticated using(driver=auth.uid() and my_role()='driver')
 with check(driver=auth.uid() and my_role()='driver' and exists(select 1 from buses b where b._id=bus and b.driver=auth.uid()));
create policy rider_read on trips for select to authenticated using(exists(select 1 from assignments a where a.student=auth.uid() and a.bus=trips.bus));
alter publication supabase_realtime add table trips;
