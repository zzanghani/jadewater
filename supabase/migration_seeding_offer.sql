-- ============================================================================
-- 시딩: 2차 가공을 선택 사항으로 — 허락한 사람에게만 조회수 보너스 (2026-12-08)
-- migration_seeding_local.sql 다음에 실행. 다시 실행해도 안전하다.
-- ============================================================================

-- true 이면 2차 가공(콘텐츠 재사용)은 필수가 아니라 상대가 고르는 선택 사항이 되고,
-- 허락한 경우에만 조회수 보너스를 준다. 허락하지 않으면 식사권만으로 진행(보너스 없음).
-- ("식사권만 주면서 요구는 많다"는 거절을 줄이려고 기본 제안을 가볍게 한다)
alter table public.seeding_settings add column if not exists secondary_optional boolean not null default false;

-- 이 후보에게 어느 계정으로 DM을 보냈는지('official' 매장 공식 / 'burner' 브랜드 협업 계정).
-- 매장의 DM 계정 설정을 바꿔도, 이미 시작한 대화의 답장은 처음 보낸 계정의 받은함에서 확인한다.
alter table public.seeding_candidates add column if not exists sent_via text;
