-- 시딩: 수집 기준에 '중앙값 조회수 최소'를 더한다 (2026-12-27 대표 결정).
-- 최근 영상 10개의 평균(min_reel_views)과 중앙값(min_median_views)을 둘 다 넘는 사람만 새 후보로 받는다.
-- 한두 개만 터진 계정(평균만 높은 계정)을 걸러 내기 위한 칸. 0이면 중앙값은 보지 않는다. 다시 실행해도 안전하다.
alter table public.seeding_settings add column if not exists min_median_views int not null default 0;
-- 전 매장 기준: 평균 5만 회 이상, 중앙값 3만 회 이상. 이미 이 값 이상으로 맞춘 매장은 건드리지 않는다.
update public.seeding_settings set min_reel_views = 50000 where min_reel_views < 50000;
update public.seeding_settings set min_median_views = 30000 where min_median_views < 30000;
