-- ============================================================================
-- 시딩: 고정 보수(현금) 2단 — 최근 영상 중앙값 조회수 기준 (2026-12-09)
-- migration_seeding_micro.sql 다음에 실행. 다시 실행해도 안전하다.
-- 중앙값이 fee_tier2_views 이상이면 fee_tier2_krw, fee_tier1_views 이상이면 fee_tier1_krw, 그 아래는 고정 보수 없음.
-- 금액이 0이면 그 구간은 쓰지 않는다. 고정 보수는 협상에서 올리지 않는다(AI는 이 금액 안에서 설득).
-- ============================================================================
alter table public.seeding_settings add column if not exists fee_tier1_views int not null default 15000;
alter table public.seeding_settings add column if not exists fee_tier1_krw int not null default 100000;
alter table public.seeding_settings add column if not exists fee_tier2_views int not null default 50000;
alter table public.seeding_settings add column if not exists fee_tier2_krw int not null default 300000;
