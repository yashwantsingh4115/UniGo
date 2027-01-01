-- Move existing driver/student logins from @trackmate.local to @unigo.local
update auth.identities set identity_data = jsonb_set(identity_data,'{email}', to_jsonb(replace(identity_data->>'email','@trackmate.local','@unigo.local')))
 where identity_data->>'email' like '%@trackmate.local';
update auth.users set email = replace(email,'@trackmate.local','@unigo.local') where email like '%@trackmate.local';
update public.profiles set email = replace(email,'@trackmate.local','@unigo.local') where email like '%@trackmate.local';
-- New users must get the new domain too
do $$ begin
  execute replace(pg_get_functiondef('public.admin_save_user(uuid,text,jsonb)'::regprocedure), '@trackmate.local', '@unigo.local');
end $$;
-- Text stored in app tables
update public.app_updates set notes = replace(notes,'TrackMate','UniGo');
update public.contacts set label = replace(label,'TrackMate','UniGo');
update public.routes set name = replace(name,'TrackMate','UniGo');
update public.buses set name = replace(name,'TrackMate','UniGo');
select email from auth.users order by 1;
