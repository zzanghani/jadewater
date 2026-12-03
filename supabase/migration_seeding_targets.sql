-- ============================================================================
-- 시딩 일정 역산 + 업로드 추적 (2026-12-03)
-- 나라별 명절·연휴(피크)를 목표로 잡고 "업로드 마감 → 방문 마감 → 비딩 완료 → 시딩 시작"을
-- 역산해 따라가며, 실제 방문→업로드 소요일을 쌓아 나라별 평균으로 보정한다.
-- migration_seeding_platforms.sql 다음에 실행. 다시 실행해도 안전하다.
-- ============================================================================

create table if not exists public.seeding_targets (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  name text not null,                       -- 예: 연말(12/31), 일본 골든위크
  countries text[] not null default '{}',   -- 이 피크에 몰리는 나라 (빈 배열=전체)
  peak_start date not null,                 -- 손님이 몰리기 시작하는 날(연휴 시작일)
  peak_end date,                            -- 연휴 끝
  source text not null default 'manual' check (source in ('holiday', 'manual')),
  holiday_key text,                         -- lib/seedingHolidays.ts 의 키 (명절에서 만든 경우)
  -- 역산 기준(만들 때 설정값을 복사해 두어 나중에 설정이 바뀌어도 당시 계획이 남는다)
  buffer_days int not null default 6,       -- 피크 며칠 전까지 업로드돼야 하나
  upload_lead_days int not null default 9,  -- 방문 → 업로드 평균 소요일
  negotiation_days int not null default 10, -- 첫 DM → 일정 확정까지
  status text not null default 'active' check (status in ('active', 'done', 'cancelled')),
  note text,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);
create index if not exists seeding_targets_store_idx on public.seeding_targets (store_id, peak_start);
alter table public.seeding_targets enable row level security;
create policy "seeding_targets_all" on public.seeding_targets
  for all to authenticated
  using (public.user_is_store_manager(store_id))
  with check (public.user_is_store_manager(store_id));

alter table public.seeding_candidates add column if not exists target_id uuid references public.seeding_targets (id) on delete set null;
alter table public.seeding_candidates add column if not exists visited_at timestamptz;      -- 실제 방문 확인
alter table public.seeding_candidates add column if not exists uploaded_at timestamptz;     -- 콘텐츠 업로드 확인
alter table public.seeding_candidates add column if not exists upload_url text;
alter table public.seeding_candidates add column if not exists upload_views int;            -- 확인 시점 조회수(보너스 판정용)
alter table public.seeding_candidates add column if not exists followup_at timestamptz;     -- 마지막 업로드 독촉 DM

alter table public.seeding_settings add column if not exists buffer_days int not null default 6;
alter table public.seeding_settings add column if not exists upload_lead_days int not null default 9;
alter table public.seeding_settings add column if not exists negotiation_days int not null default 10;

-- 대상 나라 기본값: 일본·대만·태국·중국 (2026-12-03 대표님 결정)
alter table public.seeding_settings alter column countries set default '{JP,TW,TH,CN}';
