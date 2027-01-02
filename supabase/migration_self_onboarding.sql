-- 셀프 온보딩 — 가입한 사람이 자기 브랜드·매장을 만들고 직원을 초대한다
--
-- 앱을 무료로 열어 외부 자영업자가 쓰게 하기 위한 첫 단계. 지금까지는 대표(마스터)가
-- 가입을 승인하고 SQL로 매장을 연결했다. 이제는
--   1) 가입(승인 대기) → "내 브랜드 만들기" → 브랜드 + 첫 매장이 생기고 본인은
--      그 매장의 지점장(owner) + 브랜드 관리자(is_brand_admin)가 된다
--   2) 브랜드 관리자가 매장을 더 만들고, 매장별 초대 코드를 발급한다
--   3) 직원은 가입 후 초대 코드를 넣으면 그 매장 소속으로 바로 승인된다
-- 브랜드 관리자는 "자기 매장의 지점장"으로 취급되므로 기존 RLS(매장 단위 격리)가
-- 그대로 적용된다. 여러 매장을 가진 브랜드 관리자는 switch_my_store 로 보는 매장을
-- 바꾼다. 운영사 마스터는 지금처럼 전 브랜드·전 매장을 본다.
--
-- 먼저 supabase/migration_hq_requires_approved.sql 이 적용돼 있어야 한다
-- (승인 대기 계정이 마스터로 취급되지 않게 + app.bypass_profile_guard).
-- 앱 쪽은 lib/launch.ts 의 LAUNCH_PREVIEW(그린만 true)로 가려져 있다.

alter table public.profiles add column if not exists is_brand_admin boolean not null default false;
alter table public.brands add column if not exists owner_id uuid references public.profiles (id);
alter table public.brands add column if not exists business_type text;

create table if not exists public.brand_invites (
  code text primary key,
  brand_id uuid not null references public.brands (id) on delete cascade,
  store_id uuid not null references public.stores (id) on delete cascade,
  role text not null default 'staff' check (role in ('staff', 'owner')),
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_count integer not null default 0,
  revoked_at timestamptz
);
create index if not exists brand_invites_brand_idx on public.brand_invites (brand_id, created_at desc);
alter table public.brand_invites enable row level security;

-- 내가 속한 브랜드(매장 기준). 본사·미소속 계정은 null.
create or replace function public.user_brand_id()
returns uuid language sql stable security definer set search_path = public as $$
  select s.brand_id from public.profiles p
  join public.stores s on s.id = p.store_id
  where p.id = auth.uid() and p.status = 'approved';
$$;

create or replace function public.user_is_brand_admin_of(target_brand_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    join public.stores s on s.id = p.store_id
    where p.id = auth.uid() and p.status = 'approved'
      and p.is_brand_admin and p.role = 'owner' and s.brand_id = target_brand_id
  );
$$;

drop policy if exists "brand_invites_select" on public.brand_invites;
create policy "brand_invites_select"
  on public.brand_invites for select to authenticated
  using (public.user_is_brand_admin_of(brand_id) or public.user_is_master());
-- 쓰기는 아래 RPC 로만 한다(정책 없음 = 직접 쓰기 불가).

-- 브랜드 관리자가 자기 브랜드의 매장·구성원을 보는 통로.
-- stores 테이블 정책을 넓히지 않는 이유: 앱 곳곳이 "매장이 2개 이상 보이면 운영사
-- 마스터"로 판단하므로(stores.length > 1), 브랜드 관리자에게 stores 를 여러 개
-- 보여 주면 마스터 화면이 열린다. 그래서 목록은 아래 함수로만 준다.
drop policy if exists "stores_select_brand_admin" on public.stores;

create or replace function public.list_my_brand_stores()
returns table(id uuid, name text, is_current boolean, member_count bigint)
language sql stable security definer set search_path = public as $$
  select s.id, s.name,
         s.id = (select store_id from public.profiles where id = auth.uid()),
         (select count(*) from public.profiles p where p.store_id = s.id and p.status = 'approved')
  from public.stores s
  where s.brand_id = public.user_brand_id() and public.user_is_brand_admin_of(s.brand_id)
  order by s.sort_order;
$$;

create or replace function public.list_my_brand_members()
returns table(id uuid, name text, email text, role text, store_id uuid, store_name text, is_brand_admin boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.email, p.role, p.store_id, s.name, p.is_brand_admin
  from public.profiles p
  join public.stores s on s.id = p.store_id
  where s.brand_id = public.user_brand_id() and public.user_is_brand_admin_of(s.brand_id)
    and p.status = 'approved'
  order by s.sort_order, p.is_brand_admin desc, p.role, p.name;
$$;

-- is_brand_admin 도 본인이 못 바꾸게.
create or replace function public.prevent_profile_privilege_escalation()
returns trigger language plpgsql as $$
begin
  if coalesce(current_setting('app.bypass_profile_guard', true), '') = '1' then
    return new;
  end if;
  if new.id = auth.uid() then
    if old.store_id is null and old.role = 'staff' and old.status = 'approved' and new.role = 'staff' then
      null; -- 승인된 직원의 최초 매장 선택 — store_id 변경만 허용
    else
      new.store_id := old.store_id;
    end if;
    new.role := old.role;
    new.status := old.status;
    new.department := old.department;
    new.is_brand_admin := old.is_brand_admin;
  end if;
  return new;
end;
$$;

-- 1) 내 브랜드 만들기 — 승인 대기 중인 미소속 계정만, 계정당 한 번.
create or replace function public.create_my_brand(p_brand_name text, p_store_name text, p_business_type text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me public.profiles%rowtype;
  v_brand text := btrim(coalesce(p_brand_name, ''));
  v_store text := btrim(coalesce(p_store_name, ''));
  v_full text;
  v_brand_id uuid;
  v_store_id uuid;
begin
  select * into me from public.profiles where id = auth.uid() for update;
  if me.id is null then raise exception 'NOT_SIGNED_IN'; end if;
  if me.status <> 'pending' or me.store_id is not null or me.department is not null or me.role <> 'staff' then
    raise exception 'NOT_ELIGIBLE';
  end if;
  if char_length(v_brand) < 2 or char_length(v_brand) > 30 then raise exception 'BAD_BRAND_NAME'; end if;
  if char_length(v_store) < 1 or char_length(v_store) > 30 then raise exception 'BAD_STORE_NAME'; end if;
  if exists (select 1 from public.brands where lower(name) = lower(v_brand)) then
    raise exception 'BRAND_NAME_TAKEN';
  end if;
  v_full := case when position(lower(v_brand) in lower(v_store)) > 0 then v_store else v_brand || ' ' || v_store end;
  if exists (select 1 from public.stores where lower(name) = lower(v_full)) then
    raise exception 'STORE_NAME_TAKEN';
  end if;

  insert into public.brands (name, sort_order, theme_class, review_keyword, blog_match_token, owner_id, business_type)
  values (v_brand, (select coalesce(max(sort_order), 0) + 1 from public.brands), 'theme-bestmate', v_brand, v_brand,
          me.id, nullif(btrim(coalesce(p_business_type, '')), ''))
  returning id into v_brand_id;

  insert into public.stores (name, sort_order, brand_id, short_label)
  values (v_full, (select coalesce(max(sort_order), 0) + 1 from public.stores), v_brand_id, left(v_store, 6))
  returning id into v_store_id;

  perform set_config('app.bypass_profile_guard', '1', true);
  update public.profiles
    set role = 'owner', status = 'approved', store_id = v_store_id, is_brand_admin = true
    where id = me.id;
  perform set_config('app.bypass_profile_guard', '', true);
  return v_store_id;
end;
$$;

-- 2) 매장 추가 — 브랜드 관리자만, 브랜드당 30개까지.
create or replace function public.add_brand_store(p_store_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_brand_id uuid := public.user_brand_id();
  v_brand text;
  v_store text := btrim(coalesce(p_store_name, ''));
  v_full text;
  v_store_id uuid;
begin
  if v_brand_id is null or not public.user_is_brand_admin_of(v_brand_id) then raise exception 'NOT_BRAND_ADMIN'; end if;
  if char_length(v_store) < 1 or char_length(v_store) > 30 then raise exception 'BAD_STORE_NAME'; end if;
  if (select count(*) from public.stores where brand_id = v_brand_id) >= 30 then raise exception 'STORE_LIMIT'; end if;
  select name into v_brand from public.brands where id = v_brand_id;
  v_full := case when position(lower(v_brand) in lower(v_store)) > 0 then v_store else v_brand || ' ' || v_store end;
  if exists (select 1 from public.stores where lower(name) = lower(v_full)) then raise exception 'STORE_NAME_TAKEN'; end if;
  insert into public.stores (name, sort_order, brand_id, short_label)
  values (v_full, (select coalesce(max(sort_order), 0) + 1 from public.stores), v_brand_id, left(v_store, 6))
  returning id into v_store_id;
  return v_store_id;
end;
$$;

-- 3) 초대 코드 발급 — 브랜드 관리자가 자기 브랜드 매장에 대해. 7일 유효.
create or replace function public.create_brand_invite(p_store_id uuid, p_role text default 'staff')
returns text language plpgsql security definer set search_path = public as $$
declare
  v_brand_id uuid;
  v_code text;
begin
  select brand_id into v_brand_id from public.stores where id = p_store_id;
  if v_brand_id is null or not public.user_is_brand_admin_of(v_brand_id) then raise exception 'NOT_BRAND_ADMIN'; end if;
  if p_role not in ('staff', 'owner') then raise exception 'BAD_ROLE'; end if;
  v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  insert into public.brand_invites (code, brand_id, store_id, role, created_by)
  values (v_code, v_brand_id, p_store_id, p_role, auth.uid());
  return v_code;
end;
$$;

create or replace function public.revoke_brand_invite(p_code text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.brand_invites set revoked_at = now()
  where code = upper(btrim(p_code)) and public.user_is_brand_admin_of(brand_id);
end;
$$;

-- 초대 코드가 어느 브랜드·매장 것인지 미리 보기(가입 화면 안내용).
create or replace function public.peek_brand_invite(p_code text)
returns table(brand_name text, store_name text, role text)
language sql stable security definer set search_path = public as $$
  select b.name, s.name, i.role
  from public.brand_invites i
  join public.brands b on b.id = i.brand_id
  join public.stores s on s.id = i.store_id
  where i.code = upper(btrim(p_code)) and i.revoked_at is null and i.expires_at > now();
$$;

-- 4) 초대 코드로 합류 — 미소속 계정(승인 대기 또는 승인된 미소속 직원)만.
create or replace function public.join_brand_with_invite(p_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me public.profiles%rowtype;
  inv public.brand_invites%rowtype;
begin
  select * into me from public.profiles where id = auth.uid() for update;
  if me.id is null then raise exception 'NOT_SIGNED_IN'; end if;
  if me.status not in ('pending', 'approved') or me.store_id is not null or me.department is not null or me.role <> 'staff' then
    raise exception 'NOT_ELIGIBLE';
  end if;
  select * into inv from public.brand_invites where code = upper(btrim(coalesce(p_code, ''))) for update;
  if inv.code is null or inv.revoked_at is not null or inv.expires_at <= now() then raise exception 'INVITE_INVALID'; end if;

  perform set_config('app.bypass_profile_guard', '1', true);
  update public.profiles set store_id = inv.store_id, role = inv.role, status = 'approved' where id = me.id;
  perform set_config('app.bypass_profile_guard', '', true);
  update public.brand_invites set used_count = used_count + 1 where code = inv.code;
  return inv.store_id;
end;
$$;

-- 5) 브랜드 관리자가 보는 매장 바꾸기(자기 브랜드 안에서만).
create or replace function public.switch_my_store(p_store_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_brand_id uuid;
begin
  select brand_id into v_brand_id from public.stores where id = p_store_id;
  if v_brand_id is null or not public.user_is_brand_admin_of(v_brand_id) then raise exception 'NOT_BRAND_ADMIN'; end if;
  perform set_config('app.bypass_profile_guard', '1', true);
  update public.profiles set store_id = p_store_id where id = auth.uid();
  perform set_config('app.bypass_profile_guard', '', true);
end;
$$;

-- 6) 직원 내보내기 — 브랜드 관리자가 자기 브랜드 매장 소속 계정을 미소속(승인 대기)으로.
create or replace function public.remove_brand_member(p_user_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_brand_id uuid;
begin
  select s.brand_id into v_brand_id
  from public.profiles p join public.stores s on s.id = p.store_id
  where p.id = p_user_id and not p.is_brand_admin;
  if v_brand_id is null or p_user_id = auth.uid() or not public.user_is_brand_admin_of(v_brand_id) then
    raise exception 'NOT_ALLOWED';
  end if;
  update public.profiles set store_id = null, role = 'staff', status = 'pending' where id = p_user_id;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'create_my_brand(text, text, text)', 'add_brand_store(text)', 'create_brand_invite(uuid, text)',
    'revoke_brand_invite(text)', 'peek_brand_invite(text)', 'join_brand_with_invite(text)',
    'switch_my_store(uuid)', 'remove_brand_member(uuid)', 'list_my_brand_stores()', 'list_my_brand_members()', 'user_brand_id()', 'user_is_brand_admin_of(uuid)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
