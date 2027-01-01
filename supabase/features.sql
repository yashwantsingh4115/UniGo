create table if not exists absences(student uuid references profiles on delete cascade, day date default (now() at time zone 'Asia/Kolkata')::date, primary key(student,day));
create table if not exists reports(id bigint generated always as identity primary key, bus uuid not null references buses on delete cascade, kind text not null check(kind in('Breakdown','Traffic')), "createdAt" timestamptz default now());
create table if not exists feedback(id bigint generated always as identity primary key, student uuid not null default auth.uid() references profiles on delete cascade, bus uuid not null references buses on delete cascade, rating int not null check(rating between 1 and 5), "driverRating" int not null check("driverRating" between 1 and 5), comment text check(length(comment)<=500), "createdAt" timestamptz default now());
alter table absences enable row level security;
alter table reports enable row level security;
alter table feedback enable row level security;
drop policy if exists own on absences;
create policy own on absences for all to authenticated using(student=auth.uid()) with check(student=auth.uid());
drop policy if exists add_report on reports;
create policy add_report on reports for insert to authenticated with check(exists(select 1 from buses b where b._id=bus and b.driver=auth.uid()));
drop policy if exists admin_read on reports;
create policy admin_read on reports for select to authenticated using(my_role()='admin');
drop policy if exists add_feedback on feedback;
create policy add_feedback on feedback for insert to authenticated with check(student=auth.uid() and exists(select 1 from assignments a where a.student=auth.uid() and a.bus=feedback.bus));
drop policy if exists admin_read on feedback;
create policy admin_read on feedback for select to authenticated using(my_role()='admin');
-- students must not be able to change their own assignment
drop policy if exists own on assignments;
create policy own on assignments for select to authenticated using(student=auth.uid());
grant select,insert,delete on absences to authenticated;
grant select,insert on reports, feedback to authenticated;

create or replace function student_view() returns jsonb language sql stable security definer set search_path=public as $$
 with d as (select (now() at time zone 'Asia/Kolkata')::date t)
 select jsonb_build_object('busId',b._id,'bus',b.name,'stops',r.stops,'mySeq',s.sequence,
  'seats', greatest(b.capacity - (select count(*) from assignments x where x.bus=b._id and not exists(select 1 from absences n,d where n.student=x.student and n.day=d.t)),0),
  'absent', exists(select 1 from absences n,d where n.student=a.student and n.day=d.t),
  'trip', (select to_jsonb(t) from trips t where t.bus=b._id and t.status='ONGOING'))
 from assignments a join buses b on b._id=a.bus left join routes r on r._id=b.route left join stops s on s._id=a.stop where a.student=auth.uid() $$;

create or replace function driver_skips() returns table(name text, stop text) language sql stable security definer set search_path=public as $$
 select p.name, s.name from buses b join assignments a on a.bus=b._id join absences n on n.student=a.student and n.day=(now() at time zone 'Asia/Kolkata')::date
 join profiles p on p._id=a.student left join stops s on s._id=a.stop where b.driver=auth.uid() $$;
revoke execute on function student_view(), driver_skips() from public, anon;
grant execute on function student_view(), driver_skips() to authenticated;
drop policy if exists student_report on public.reports;
create policy student_report on public.reports for insert to authenticated with check(exists(select 1 from public.assignments a where a.student=auth.uid() and a.bus=reports.bus));
notify pgrst, 'reload schema';

-- Emergency contacts: student null = shown to everyone (transport office)
create table if not exists contacts(id bigint generated always as identity primary key, label text not null, phone text not null, student uuid references profiles on delete cascade);
alter table contacts enable row level security;
drop policy if exists admin_all on contacts;
create policy admin_all on contacts for all to authenticated using(my_role()='admin') with check(my_role()='admin');
drop policy if exists read_own on contacts;
create policy read_own on contacts for select to authenticated using(student is null or student=auth.uid());
grant select,insert,delete on contacts to authenticated;
create or replace function my_driver() returns table(name text, phone text) language sql stable security definer set search_path=public as $$
 select p.name, p.phone from assignments a join buses b on b._id=a.bus join profiles p on p._id=b.driver where a.student=auth.uid() $$;
revoke execute on function my_driver() from public, anon;
grant execute on function my_driver() to authenticated;
notify pgrst, 'reload schema';
