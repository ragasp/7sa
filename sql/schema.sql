-- HESSATY (حصتي) classroom schema
create extension if not exists pgcrypto;

create table if not exists public.cls_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  email text,
  avatar_url text,
  role text not null default 'student' check (role in ('student','host')),
  created_at timestamptz not null default now()
);

create table if not exists public.cls_settings (
  id int primary key default 1,
  host_code_hash text not null,
  updated_at timestamptz not null default now(),
  constraint cls_settings_single check (id = 1)
);

create table if not exists public.cls_sessions (
  id uuid primary key default gen_random_uuid(),
  room text not null unique,
  join_code text not null unique,
  title text not null,
  host_id uuid not null references auth.users(id) on delete cascade,
  host_name text not null default '',
  status text not null default 'live' check (status in ('live','ended')),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  settings jsonb not null default '{}'::jsonb
);
create index if not exists cls_sessions_host_idx on public.cls_sessions(host_id, started_at desc);

create table if not exists public.cls_attendance (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.cls_sessions(id) on delete cascade,
  user_id uuid,
  display_name text not null,
  role text not null default 'student',
  joined_at timestamptz not null default now(),
  left_at timestamptz
);
create index if not exists cls_attendance_session_idx on public.cls_attendance(session_id, joined_at);

create table if not exists public.cls_notes (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references public.cls_sessions(id) on delete cascade,
  host_id uuid not null,
  kind text not null default 'summary',
  title text,
  body text not null,
  created_at timestamptz not null default now()
);

-- helpers -------------------------------------------------------------
create or replace function public.cls_hash(p text) returns text
language sql immutable as $$ select encode(digest(p,'sha256'),'hex') $$;

create or replace function public.cls_claim_host(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_ok boolean;
begin
  if auth.uid() is null then return jsonb_build_object('ok',false,'error','auth'); end if;
  select (host_code_hash = cls_hash(trim(p_code))) into v_ok from cls_settings where id = 1;
  if coalesce(v_ok,false) then
    update cls_profiles set role = 'host' where id = auth.uid();
    return jsonb_build_object('ok',true);
  end if;
  return jsonb_build_object('ok',false,'error','bad_code');
end $$;

create or replace function public.cls_update_host_code(p_new text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_role text;
begin
  select role into v_role from cls_profiles where id = auth.uid();
  if v_role is distinct from 'host' then return jsonb_build_object('ok',false,'error','forbidden'); end if;
  if length(trim(p_new)) < 6 then return jsonb_build_object('ok',false,'error','too_short'); end if;
  insert into cls_settings(id, host_code_hash, updated_at) values (1, cls_hash(trim(p_new)), now())
  on conflict (id) do update set host_code_hash = excluded.host_code_hash, updated_at = now();
  return jsonb_build_object('ok',true);
end $$;

create or replace function public.cls_room_info(p_room text) returns jsonb
language sql security definer set search_path = public as $$
  select jsonb_build_object('id',s.id,'room',s.room,'title',s.title,'host_id',s.host_id,'host_name',s.host_name,'status',s.status)
  from cls_sessions s where s.room = p_room;
$$;

create or replace function public.cls_join_by_code(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s cls_sessions;
begin
  if auth.uid() is null then return jsonb_build_object('ok',false,'error','auth'); end if;
  select * into s from cls_sessions
   where upper(trim(join_code)) = upper(trim(p_code)) and status = 'live'
   order by started_at desc limit 1;
  if s.id is null then return jsonb_build_object('ok',false,'error','not_found'); end if;
  return jsonb_build_object('ok',true,'id',s.id,'room',s.room,'title',s.title,'host_name',s.host_name,'started_at',s.started_at);
end $$;

grant execute on function public.cls_claim_host(text) to authenticated;
grant execute on function public.cls_update_host_code(text) to authenticated;
grant execute on function public.cls_room_info(text) to authenticated;
grant execute on function public.cls_join_by_code(text) to authenticated;

-- RLS ----------------------------------------------------------------
alter table public.cls_profiles enable row level security;
alter table public.cls_settings enable row level security;
alter table public.cls_sessions enable row level security;
alter table public.cls_attendance enable row level security;
alter table public.cls_notes enable row level security;

drop policy if exists p_profiles_self on public.cls_profiles;
drop policy if exists p_profiles_ins on public.cls_profiles;
drop policy if exists p_profiles_upd on public.cls_profiles;
create policy p_profiles_self on public.cls_profiles for select to authenticated using (id = auth.uid());
create policy p_profiles_ins on public.cls_profiles for insert to authenticated with check (id = auth.uid());
create policy p_profiles_upd on public.cls_profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists p_sessions_sel on public.cls_sessions;
drop policy if exists p_sessions_ins on public.cls_sessions;
drop policy if exists p_sessions_upd on public.cls_sessions;
create policy p_sessions_sel on public.cls_sessions for select to authenticated using (host_id = auth.uid());
create policy p_sessions_ins on public.cls_sessions for insert to authenticated
  with check (host_id = auth.uid() and exists (select 1 from public.cls_profiles p where p.id = auth.uid() and p.role = 'host'));
create policy p_sessions_upd on public.cls_sessions for update to authenticated using (host_id = auth.uid()) with check (host_id = auth.uid());

drop policy if exists p_att_ins on public.cls_attendance;
drop policy if exists p_att_sel on public.cls_attendance;
drop policy if exists p_att_upd on public.cls_attendance;
create policy p_att_ins on public.cls_attendance for insert to authenticated with check (true);
create policy p_att_sel on public.cls_attendance for select to authenticated
  using (exists (select 1 from public.cls_sessions s where s.id = session_id and s.host_id = auth.uid()));
create policy p_att_upd on public.cls_attendance for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists p_notes_all on public.cls_notes;
create policy p_notes_all on public.cls_notes for all to authenticated using (host_id = auth.uid()) with check (host_id = auth.uid());

-- storage bucket for shared board pages -------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('cls-boards','cls-boards', true, 10485760)
on conflict (id) do update set public = true, file_size_limit = 10485760;

drop policy if exists cls_boards_ins on storage.objects;
create policy cls_boards_ins on storage.objects for insert to authenticated with check (bucket_id = 'cls-boards');

-- initial host code ---------------------------------------------------
insert into public.cls_settings (id, host_code_hash)
values (1, public.cls_hash('HESSATY2026'))
on conflict (id) do nothing;
