-- 시딩 투트랙 (2026-12-27 대표 결정). migration_seeding_median.sql 다음에 실행. 다시 실행해도 안전하다.
--   크리에이터(creator): 평균·중앙값 조회수가 높은 검증된 사람 — 기존 칸(min_followers·max_followers·min_reel_views·min_median_views)이 이 트랙의 기준. 현금 고정 보수 대상.
--   루키(rookie): 가능성을 보는 사람 — 아래 rookie_* 칸이 기준. 식사권 + 조회수 보너스만(현금 고정 보수 없음).
-- 새 후보는 크리에이터 기준을 넘으면 creator, 아니고 루키 기준을 넘으면 rookie, 둘 다 아니면 받지 않는다.
-- rookie_min_views 가 0인 매장은 투트랙을 쓰지 않는다(기존 기준 하나로 찾고 track 은 비워 둔다).
alter table public.seeding_settings add column if not exists rookie_min_followers int not null default 3000;
alter table public.seeding_settings add column if not exists rookie_max_followers int not null default 20000;
alter table public.seeding_settings add column if not exists rookie_min_views int not null default 20000; -- 0이면 루키 트랙을 쓰지 않는다
alter table public.seeding_candidates add column if not exists track text check (track in ('rookie', 'creator'));
create index if not exists seeding_candidates_track_idx on public.seeding_candidates (store_id, track);

-- 중앙값 기준을 쓰지 않는 매장(min_median_views = 0, 예: 스타필드하남)은 투트랙을 쓰지 않는다 — 예전 한 가지 기준 그대로 찾고, 트랙 표시도 붙이지 않는다.
update public.seeding_settings set rookie_min_views = 0 where min_median_views = 0 and rookie_min_views <> 0;

-- 투트랙 매장의 크리에이터 팔로워 상한을 10만으로(조회수 5만이 나오는 사람이 예전 상한 5만에 걸려 빠지던 문제). 더 높게 잡아 둔 매장은 그대로.
update public.seeding_settings set max_followers = 100000 where rookie_min_views > 0 and max_followers > 0 and max_followers < 100000;

-- 이미 모아 둔 사람에게 트랙 표시를 채운다(표시용 — 이미 오간 조건은 바뀌지 않는다).
with m as (
  select c.id,
         c.avg_reel_views as avg,
         coalesce((select percentile_cont(0.5) within group (order by (r->>'views')::numeric)
                     from jsonb_array_elements(coalesce(c.recent_reels, '[]'::jsonb)) r
                    where (r->>'views') ~ '^[0-9]+$'
                   having count(*) >= 6), c.avg_reel_views) as med,
         s.min_reel_views, s.min_median_views
    from public.seeding_candidates c
    join public.seeding_settings s on s.store_id = c.store_id
   where c.track is null and s.rookie_min_views > 0
)
update public.seeding_candidates c
   set track = case when coalesce(m.avg, 0) >= m.min_reel_views and coalesce(m.med, 0) >= m.min_median_views then 'creator' else 'rookie' end
  from m
 where m.id = c.id;
