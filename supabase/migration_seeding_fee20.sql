-- 시딩: 고정 보수 2구간 금액을 30만 → 20만원으로 (2026-12-27 대표 결정).
-- 중앙값 조회수 1.5만 이상 10만원, 5만 이상 20만원. migration_seeding_fee.sql 다음에 실행. 다시 실행해도 안전하다.
-- 매장이 따로 바꿔 둔 금액은 건드리지 않고, 예전 기본값(30만)인 매장만 20만으로 맞춘다.
alter table public.seeding_settings alter column fee_tier2_krw set default 200000;
update public.seeding_settings set fee_tier2_krw = 200000 where fee_tier2_krw = 300000;
