-- 인플루언서 시딩 — 대화에 사람이 직접 한마디 보내기.
-- 지점장·대표가 한국어로 쓴 글을 상대 언어로 옮겨 확인한 뒤 '보내기'를 누르면 여기 담기고,
-- 맥미니 작업기가 다음 회차에 그대로 보낸 뒤 비운다(보낸 글은 seeding_messages 에 source='manager' 로 남는다).
-- 여러 번 실행해도 안전하다.
alter table public.seeding_candidates
  add column if not exists manager_msg text,            -- 보낼 글(상대 언어)
  add column if not exists manager_msg_ko text,         -- 쓴 사람이 적은 한국어 원문
  add column if not exists manager_msg_at timestamptz,  -- '보내기'를 누른 시각
  add column if not exists manager_msg_by uuid references auth.users (id);
