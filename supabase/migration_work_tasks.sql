-- 게시판 개편 1단계: 업무(할 일) 칸 (2026-12-27).
-- 카톡으로 흘러가 버리는 업무를 "한 줄 + 담당자 + 기한"으로 남기고, 끝내면 한 줄 보고를 남긴다.
-- 매장 단위. 그 매장에 속한 사람(지점장·직원·파트타이머)과 본사(마스터·팀)가 보고 쓸 수 있다. 다시 실행해도 안전하다.
create table if not exists public.work_tasks (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  note text,
  assignee_id uuid references public.profiles (id) on delete set null, -- 비어 있으면 '담당자 미정'
  created_by uuid not null references public.profiles (id),
  due_date date,
  repeat text not null default 'none' check (repeat in ('none', 'weekly', 'monthly')), -- 완료하면 다음 회차가 자동으로 생긴다
  status text not null default 'todo' check (status in ('todo', 'doing', 'done')),
  done_note text,          -- 완료 보고 한 줄
  done_at timestamptz,
  done_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists work_tasks_store_status_idx on public.work_tasks (store_id, status, due_date);
create index if not exists work_tasks_assignee_idx on public.work_tasks (assignee_id, status);

alter table public.work_tasks enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'work_tasks' and policyname = 'work_tasks_select') then
    create policy "work_tasks_select" on public.work_tasks for select to authenticated using (public.user_can_access_store(store_id));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'work_tasks' and policyname = 'work_tasks_insert') then
    create policy "work_tasks_insert" on public.work_tasks for insert to authenticated with check (public.user_can_access_store(store_id) and created_by = auth.uid());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'work_tasks' and policyname = 'work_tasks_update') then
    create policy "work_tasks_update" on public.work_tasks for update to authenticated using (public.user_can_access_store(store_id)) with check (public.user_can_access_store(store_id));
  end if;
  -- 지우기는 올린 사람과 지점장·마스터만.
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'work_tasks' and policyname = 'work_tasks_delete') then
    create policy "work_tasks_delete" on public.work_tasks for delete to authenticated using (created_by = auth.uid() or public.user_is_store_manager(store_id));
  end if;
end $$;
