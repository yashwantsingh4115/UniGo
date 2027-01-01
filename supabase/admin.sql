grant usage on schema public to authenticated;
grant select, insert, update, delete on public.routes, public.stops, public.buses, public.assignments, public.trips to authenticated;
grant select on public.profiles to authenticated;
grant update(name,email,phone,"firstLogin") on public.profiles to authenticated;

create or replace function public.admin_save_user(p_id uuid, p_role text, d jsonb) returns uuid
language plpgsql security definer set search_path=public,extensions as $$
declare
  v_id uuid := coalesce(p_id, gen_random_uuid());
  v_name text := lower(trim(d->>'username'));
  v_email text := v_name || '@unigo.local';
  v_pass text := nullif(trim(d->>'password'), '');
begin
  if public.my_role() is distinct from 'admin' then raise exception 'Only an admin can do this'; end if;
  if p_role not in ('driver','student') then raise exception 'Invalid role'; end if;
  if p_id is null then
    if coalesce(v_name,'') = '' then raise exception 'Username is required'; end if;
    if exists(select 1 from profiles where lower(username)=v_name) then raise exception 'Username already exists'; end if;
    insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change)
    values('00000000-0000-0000-0000-000000000000',v_id,'authenticated','authenticated',v_email,
      crypt(coalesce(v_pass, upper(v_name)), gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{}',now(),now(),'','','','');
    insert into auth.identities(id,user_id,provider_id,provider,identity_data,created_at,updated_at)
    values(gen_random_uuid(),v_id,v_id::text,'email',jsonb_build_object('sub',v_id::text,'email',v_email),now(),now());
  else
    if not exists(select 1 from profiles where _id=p_id and role=p_role) then raise exception 'User not found'; end if;
    if v_pass is not null then update auth.users set encrypted_password=crypt(v_pass, gen_salt('bf')) where id=p_id; end if;
    if v_name <> '' and v_name <> (select lower(username) from profiles where _id=p_id) then
      update auth.users set email=v_email where id=p_id;
      update auth.identities set identity_data=jsonb_set(identity_data,'{email}',to_jsonb(v_email)) where user_id=p_id;
    end if;
  end if;
  update profiles set role=p_role, username=coalesce(nullif(trim(d->>'username'),''),username),
    name=coalesce(d->>'name',name), phone=coalesce(d->>'phone',phone), email=coalesce(d->>'email',email) where _id=v_id;
  return v_id;
end $$;

create or replace function public.admin_delete_user(p_id uuid) returns void
language plpgsql security definer set search_path=public as $$
begin
  if public.my_role() is distinct from 'admin' then raise exception 'Only an admin can do this'; end if;
  if exists(select 1 from profiles where _id=p_id and role='admin') then raise exception 'An admin account cannot be deleted'; end if;
  delete from trips where driver=p_id;
  delete from auth.users where id=p_id;
end $$;

revoke execute on function public.admin_save_user(uuid,text,jsonb), public.admin_delete_user(uuid) from public, anon;
grant execute on function public.admin_save_user(uuid,text,jsonb), public.admin_delete_user(uuid), public.my_role() to authenticated;
