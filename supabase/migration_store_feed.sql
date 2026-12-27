-- 게시판 개편 2단계: 우리 매장 피드 (2026-12-27).
--   praise   = 칭찬 카드(동료에게 한 줄). 전 매장이 함께 본다.
--   handover = 오늘의 한마디(다음 근무자에게 남기는 메모). 그 매장 사람만 본다.
-- 지점장·직원·파트타이머 누구나 쓴다. 다시 실행해도 안전하다.
create table if not exists public.store_feed (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  kind text not null check (kind in ('praise', 'handover')),
  author_id uuid not null references public.profiles (id),
  target_id uuid references public.profiles (id) on delete set null, -- 칭찬받는 사람
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists store_feed_store_idx on public.store_feed (store_id, created_at desc);
create index if not exists store_feed_praise_idx on public.store_feed (kind, created_at desc);
create index if not exists store_feed_target_idx on public.store_feed (target_id, created_at desc);

create table if not exists public.store_feed_likes (
  post_id uuid not null references public.store_feed (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

alter table public.store_feed enable row level security;
alter table public.store_feed_likes enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'store_feed' and policyname = 'store_feed_select') then
    create policy "store_feed_select" on public.store_feed for select to authenticated using (kind = 'praise' or public.user_can_access_store(store_id));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'store_feed' and policyname = 'store_feed_insert') then
    create policy "store_feed_insert" on public.store_feed for insert to authenticated with check (public.user_can_access_store(store_id) and author_id = auth.uid());
  end if;
  -- 지우기는 쓴 사람과 지점장·마스터만. 고치기는 없다(지우고 다시 쓴다).
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'store_feed' and policyname = 'store_feed_delete') then
    create policy "store_feed_delete" on public.store_feed for delete to authenticated using (author_id = auth.uid() or public.user_is_store_manager(store_id));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'store_feed_likes' and policyname = 'store_feed_likes_select') then
    create policy "store_feed_likes_select" on public.store_feed_likes for select to authenticated using (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'store_feed_likes' and policyname = 'store_feed_likes_insert') then
    create policy "store_feed_likes_insert" on public.store_feed_likes for insert to authenticated with check (user_id = auth.uid());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'store_feed_likes' and policyname = 'store_feed_likes_delete') then
    create policy "store_feed_likes_delete" on public.store_feed_likes for delete to authenticated using (user_id = auth.uid());
  end if;
end $$;
