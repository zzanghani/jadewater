-- ============================================================================
-- 인스타그램 인플루언서 시딩 자동화 (2026-12-03)
-- 맥미니 작업기가 조건(팔로워·릴스 조회수·국가)에 맞는 인플루언서를 찾아 DM으로
-- 시딩 제안(식사권·릴스 공동게시·2차 가공·조회수 보너스)을 상대 언어로 보내고,
-- 대화·비딩을 이어가 방문 일정까지 잡으면 지점장에게 알림 → 지점장이 진행/보류 결정.
-- 지점장(자기 매장)·본사 마스터만 본다. 다시 실행해도 안전하다.
-- ============================================================================

-- 매장별 시딩 조건·제안 내용
create table if not exists public.seeding_settings (
  store_id uuid primary key references public.stores (id) on delete cascade,
  enabled boolean not null default false,
  -- 검색 조건
  min_followers int not null default 5000,
  min_reel_views int not null default 20000,          -- 최근 릴스 평균 조회수 하한
  countries text[] not null default '{KR,JP,US}',     -- ISO 국가 코드
  search_hashtags text[] not null default '{}',       -- 검색에 쓸 해시태그 (예: seoulfood, 성수맛집)
  search_locations text[] not null default '{}',      -- 위치 태그 이름
  -- 제안 내용 (기본 제안) 과 비딩 상한
  offer_meal_krw int not null default 100000,         -- 식사권 지원 금액
  max_meal_krw int not null default 150000,           -- 비딩 시 식사권 상한
  offer_collab boolean not null default true,         -- 릴스 공동 게시자(collab) 요청
  offer_secondary_use boolean not null default true,  -- 2차 가공(매장 채널·광고 재사용) 허용 요청
  bonus_views int not null default 100000,            -- 이 조회수 이상이면 보너스
  bonus_krw int not null default 100000,              -- 보너스 금액
  max_bonus_krw int not null default 200000,          -- 비딩 시 보너스 상한
  -- 운영 안전장치
  daily_dm_cap int not null default 10,               -- 하루 DM 발송 상한
  require_dm_approval boolean not null default true,  -- DM 보내기 전 지점장 승인 필요
  sender_account text not null default 'official'
    check (sender_account in ('official', 'burner')), -- DM을 보낼 계정 (공식/가계정)
  brief text,                                          -- AI가 참고할 매장 소개(메뉴·분위기·위치·영업시간)
  updated_by uuid references auth.users (id),
  updated_at timestamptz not null default now()
);

alter table public.seeding_settings enable row level security;
drop policy if exists "seeding_settings_all" on public.seeding_settings;
create policy "seeding_settings_all" on public.seeding_settings
  for all to authenticated
  using (public.user_is_store_manager(store_id))
  with check (public.user_is_store_manager(store_id));

-- 후보(인플루언서) — 발견부터 방문 완료까지 한 행
create table if not exists public.seeding_candidates (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  ig_handle text not null,                 -- @ 없는 아이디
  ig_user_id text,
  display_name text,
  country text,                            -- ISO 코드 추정
  language text,                           -- DM 언어 (ko, ja, en, zh, ...)
  followers int,
  avg_reel_views int,
  max_reel_views int,
  recent_reels jsonb,                      -- [{url, views, posted_at, caption}]
  bio text,
  score numeric,                           -- 작업기 점수(조건 대비)
  -- found 발견 · rejected 지점장 제외 · dm_approved DM 승인(발송 대기) · dm_sent DM 보냄
  -- negotiating 대화 중 · agreed 조건 합의(일정 조율) · scheduled 일정 제안(지점장 결정 대기)
  -- approved 진행 확정 · declined 보류 · done 방문 완료 · no_reply 답 없음 · failed 실패
  status text not null default 'found'
    check (status in ('found','rejected','dm_approved','dm_sent','negotiating','agreed','scheduled','approved','declined','done','no_reply','failed')),
  proposed_terms jsonb,                    -- 처음 제안 {meal_krw, collab, secondary_use, bonus_views, bonus_krw}
  agreed_terms jsonb,                      -- 합의 조건 (같은 구조 + 메모)
  visit_at timestamptz,                    -- 방문 예정
  visit_party int,
  ai_summary text,                         -- 대화 요약(지점장용 한국어)
  manager_decision text check (manager_decision in ('approve','decline')),
  decided_by uuid references auth.users (id),
  decided_at timestamptz,
  manager_note text,
  dm_sent_at timestamptz,
  last_message_at timestamptz,
  last_in_at timestamptz,                  -- 상대가 마지막으로 답한 시각
  notified_at timestamptz,                 -- 지점장 푸시 보낸 시각
  worker_note text,
  found_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (store_id, ig_handle)
);
create index if not exists seeding_candidates_store_status_idx on public.seeding_candidates (store_id, status, updated_at desc);

alter table public.seeding_candidates enable row level security;
drop policy if exists "seeding_candidates_all" on public.seeding_candidates;
create policy "seeding_candidates_all" on public.seeding_candidates
  for all to authenticated
  using (public.user_is_store_manager(store_id))
  with check (public.user_is_store_manager(store_id));

-- DM 대화 기록
create table if not exists public.seeding_messages (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null references public.seeding_candidates (id) on delete cascade,
  direction text not null check (direction in ('out', 'in')),
  source text not null default 'ai' check (source in ('ai', 'manager', 'influencer', 'system')),
  text text not null,
  lang text,
  translated_ko text,                      -- 지점장용 한국어 번역(AI)
  sent_at timestamptz not null default now()
);
create index if not exists seeding_messages_candidate_idx on public.seeding_messages (candidate_id, sent_at);

alter table public.seeding_messages enable row level security;
drop policy if exists "seeding_messages_select" on public.seeding_messages;
create policy "seeding_messages_select" on public.seeding_messages
  for select to authenticated
  using (exists (select 1 from public.seeding_candidates c where c.id = candidate_id and public.user_is_store_manager(c.store_id)));
drop policy if exists "seeding_messages_insert" on public.seeding_messages;
create policy "seeding_messages_insert" on public.seeding_messages
  for insert to authenticated
  with check (exists (select 1 from public.seeding_candidates c where c.id = candidate_id and public.user_is_store_manager(c.store_id)));

-- 기능 모듈: brand_modules 표가 있는 환경이면 기존 브랜드에 'seeding' 모듈을 켠다.
do $$
begin
  if to_regclass('public.brand_modules') is not null then
    insert into public.brand_modules (brand_id, module_key, status, note)
    select b.id, 'seeding', 'active', '운영사 내부 브랜드'
    from public.brands b
    on conflict (brand_id, module_key) do nothing;
  end if;
end $$;
