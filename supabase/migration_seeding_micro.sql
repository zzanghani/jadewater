-- ============================================================================
-- 시딩: 마이크로 인플루언서 조건 — 팔로워 상한 + 한국 거주·유학생 우선 (2026-12-05)
-- migration_seeding_targets.sql 다음에 실행. 다시 실행해도 안전하다.
-- ============================================================================

-- 팔로워 상한. 0 = 상한 없음. (큰 계정은 식사권만으로 잘 오지 않아 1만 이하에서 찾는다)
alter table public.seeding_settings add column if not exists max_followers int not null default 0;
-- 한국에 살고 있는 외국인(교환학생·유학생·거주자)을 우선한다 — 점수 가산 + 관련 검색어 추가
alter table public.seeding_settings add column if not exists prefer_kr_residents boolean not null default false;
-- 작업기가 소개글·게시글에서 찾은 근거. 예: "유학생 · 留学", "한국 거주 · ソウル在住". 없으면 null.
alter table public.seeding_candidates add column if not exists resident_hint text;

-- 구간 보너스: 기준 조회수(bonus_views)를 넘으면 bonus_krw, 그 뒤 bonus_step_views 마다 bonus_step_krw 추가.
-- 예: 10만 회 10만 원, 이후 10만 회마다 5만 원 → 20만 회 15만 원, 30만 회 20만 원.
-- bonus_step_views = 0 이면 구간 없음. bonus_total_cap_krw = 0 이면 총액 상한 없음.
alter table public.seeding_settings add column if not exists bonus_step_views int not null default 0;
alter table public.seeding_settings add column if not exists bonus_step_krw int not null default 0;
alter table public.seeding_settings add column if not exists bonus_total_cap_krw int not null default 0;

-- 발송 전 확인: DM 승인(dm_approved) 뒤 앱이 초안을 만들어 저장하고, 지점장이 글을 확인해 '진행'을 눌러야
-- (dm_confirmed_at) 작업기가 그 글 그대로 보낸다. 'DM 전 승인'이 꺼진 매장은 확인 없이 나간다.
alter table public.seeding_candidates add column if not exists dm_draft text;
alter table public.seeding_candidates add column if not exists dm_draft_ko text;
alter table public.seeding_candidates add column if not exists dm_draft_at timestamptz;
alter table public.seeding_candidates add column if not exists dm_confirmed_at timestamptz;
alter table public.seeding_candidates add column if not exists dm_confirmed_by uuid;
