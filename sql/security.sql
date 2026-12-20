-- 7SA security hardening
-- Applied to the live project on 2026-12-20. Safe to re-run.

create extension if not exists pgcrypto;

-- 1) host code ------------------------------------------------------------
-- Was: bare sha256 (unsalted, fast to brute force for a 6-character code).
-- Now: bcrypt (blowfish, cost 12) with an automatic upgrade of the old hash
-- the first time the code is entered correctly. No plaintext is stored or
-- written anywhere by this migration.

create table if not exists public.cls_login_attempts (
  id bigserial primary key,
  user_id uuid not null,
  ok boolean not null default false,
  at timestamptz not null default now()
);
create index if not exists cls_login_attempts_idx on public.cls_login_attempts (user_id, at desc);
alter table public.cls_login_attempts enable row level security;

create or replace function public.cls_claim_host(p_code text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_hash text;
  v_ok boolean;
  v_fails int;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;

  -- keep the attempt log small
  delete from cls_login_attempts where at < now() - interval '2 days';

  -- at most 8 wrong codes per user per 15 minutes
  select count(*) into v_fails
    from cls_login_attempts
   where user_id = auth.uid() and ok = false and at > now() - interval '15 minutes';
  if v_fails >= 8 then
    return jsonb_build_object('ok', false, 'error', 'too_many');
  end if;

  if p_code is null or length(trim(p_code)) = 0 then
    return jsonb_build_object('ok', false, 'error', 'bad_code');
  end if;

  select host_code_hash into v_hash from cls_settings where id = 1;
  if v_hash is null then
    return jsonb_build_object('ok', false, 'error', 'bad_code');
  end if;

  if v_hash like '$2%' then
    v_ok := (v_hash = crypt(trim(p_code), v_hash));
  else
    -- legacy sha256 hash: verify once, then replace it with bcrypt
    v_ok := (v_hash = cls_hash(trim(p_code)));
    if v_ok then
      update cls_settings
         set host_code_hash = crypt(trim(p_code), gen_salt('bf', 12)),
             updated_at = now()
       where id = 1;
    end if;
  end if;

  insert into cls_login_attempts (user_id, ok) values (auth.uid(), coalesce(v_ok, false));

  if coalesce(v_ok, false) then
    update cls_profiles set role = 'host' where id = auth.uid();
    return jsonb_build_object('ok', true);
  end if;
  return jsonb_build_object('ok', false, 'error', 'bad_code');
end $$;

create or replace function public.cls_update_host_code(p_new text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_role text;
begin
  select role into v_role from cls_profiles where id = auth.uid();
  if v_role is distinct from 'host' then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if p_new is null or length(trim(p_new)) < 6 then
    return jsonb_build_object('ok', false, 'error', 'too_short');
  end if;
  insert into cls_settings (id, host_code_hash, updated_at)
  values (1, crypt(trim(p_new), gen_salt('bf', 12)), now())
  on conflict (id) do update
    set host_code_hash = excluded.host_code_hash, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;

grant execute on function public.cls_claim_host(text) to authenticated;
grant execute on function public.cls_update_host_code(text) to authenticated;

-- 2) attendance: a student may only write her own row ----------------------
drop policy if exists p_att_ins on public.cls_attendance;
create policy p_att_ins on public.cls_attendance for insert to authenticated
  with check (user_id = auth.uid());

-- 3) storage: only the host may upload into the board bucket --------------
-- (before: any signed-in user could write anything into the public bucket)
drop policy if exists cls_boards_ins on storage.objects;
create policy cls_boards_ins on storage.objects for insert to authenticated
  with check (
    bucket_id = 'cls-boards'
    and (
      exists (select 1 from public.cls_profiles p where p.id = auth.uid() and p.role = 'host')
      or exists (
        select 1 from public.cls_sessions s
         where s.host_id = auth.uid()
           and s.id::text = split_part(objects.name, '/', 1)
      )
    )
  );

-- 4) knowledge base search: server-side only ------------------------------
revoke execute on function public.match_kb_chunks from anon;
revoke execute on function public.match_kb_chunks from authenticated;
