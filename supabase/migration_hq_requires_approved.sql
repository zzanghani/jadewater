-- 본사(HQ) 권한 판정 강화 — "매장이 없는 계정 = 본사"에서 "승인된 본사 계정"으로
--
-- 지금까지 RLS 도우미 함수들은 profiles.store_id 가 비어 있으면 본사(마스터)로
-- 봤다. 그런데 방금 가입해 승인 대기 중인 계정, 거절된 계정, 승인은 됐지만 아직
-- 매장을 안 고른 직원 계정도 store_id 가 비어 있어서, 앱 화면은 막혀 있어도
-- DB(API)에서는 마스터와 똑같이 전 매장 데이터를 읽고 쓸 수 있었다.
-- 또 본인 프로필의 department 를 스스로 바꾸는 것도 막혀 있지 않았다.
--
-- 바꾸는 것:
--   * 본사 = status 'approved' 이고 store_id 가 비어 있으며,
--            (부서가 있는 팀 계정) 또는 (role 'owner' 인 마스터)
--   * 매장 소속 계정도 status 'approved' 일 때만 통과
--   * 본인 프로필 수정으로 department 를 못 바꾸게
-- 재실행 가능. 기존 정상 계정(마스터·팀·지점장·직원)의 권한은 그대로다.

create or replace function public.user_is_master()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and status = 'approved'
      and store_id is null and department is null and role = 'owner'
  );
$$;

create or replace function public.user_is_hq()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and status = 'approved' and store_id is null
      and (department is not null or role = 'owner')
  );
$$;

create or replace function public.user_is_hr_team()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and status = 'approved'
      and (
        department in ('rnd', 'ops')
        or (store_id is null and department is null and role = 'owner') -- 마스터 계정
      )
  );
$$;

create or replace function public.user_can_access_store_ops(target_store_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and status = 'approved'
      and department is null
      and ((store_id is null and role = 'owner') or store_id = target_store_id)
  );
$$;

create or replace function public.user_can_view_store_ops(target_store_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and status = 'approved'
      and (
        (department is null and ((store_id is null and role = 'owner') or store_id = target_store_id))
        or department = 'rnd'
      )
  );
$$;

create or replace function public.user_can_access_store(target_store_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and status = 'approved'
      and (
        store_id = target_store_id
        or (store_id is null and (department is not null or role = 'owner'))
      )
  );
$$;

create or replace function public.user_is_store_manager(target_store_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and status = 'approved'
      and department is null
      and role = 'owner'
      and (store_id is null or store_id = target_store_id)
  );
$$;

create or replace function public.user_can_access_payment_requests(target_store_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.user_is_store_manager(target_store_id)
    or exists (
      select 1 from public.profiles
      where id = auth.uid() and status = 'approved' and department is not null
    );
$$;

create or replace function public.user_can_access_inventory(target_store_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.user_can_access_store_ops(target_store_id)
    or exists (
      select 1 from public.profiles
      where id = auth.uid() and status = 'approved' and department = 'rnd'
    );
$$;

create or replace function public.get_daily_closings_totals(p_start date, p_end date)
returns table(date date, store_id uuid, grand_total numeric)
language sql stable security definer set search_path = public as $$
  select dc.date, dc.store_id, dc.grand_total
  from public.daily_closings dc
  where dc.date >= p_start
    and dc.date <= p_end
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.status = 'approved'
        and (p.department is not null or (p.store_id is null and p.role = 'owner'))
    );
$$;

-- 승인은 됐지만 아직 소속 매장을 안 고른 직원 — 매장 선택 화면(StorePicker)에서
-- 매장 이름 목록만 읽을 수 있게 한다(다른 데이터 권한은 없다).
create or replace function public.user_needs_store_pick()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and status = 'approved'
      and store_id is null and department is null and role = 'staff'
  );
$$;

drop policy if exists "stores_select_authenticated" on public.stores;
create policy "stores_select_authenticated"
  on public.stores for select
  to authenticated
  using (public.user_can_access_store(id) or public.user_needs_store_pick());

-- 본인 프로필 수정으로 권한 칸(role·status·store_id·department)을 못 바꾸게.
-- 온보딩 RPC처럼 서버 쪽 함수가 의도적으로 바꿀 때는 트랜잭션 안에서만
-- app.bypass_profile_guard 를 켠다(API 로는 켤 수 없다).
create or replace function public.prevent_profile_privilege_escalation()
returns trigger language plpgsql as $$
begin
  if coalesce(current_setting('app.bypass_profile_guard', true), '') = '1' then
    return new;
  end if;
  if new.id = auth.uid() then
    if old.store_id is null and old.role = 'staff' and old.status = 'approved' and new.role = 'staff' then
      -- 승인된 직원의 최초 매장 선택 — store_id 변경만 허용
      null;
    else
      new.store_id := old.store_id;
    end if;
    new.role := old.role;
    new.status := old.status;
    new.department := old.department;
  end if;
  return new;
end;
$$;
