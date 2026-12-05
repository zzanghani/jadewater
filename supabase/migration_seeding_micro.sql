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
