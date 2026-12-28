-- 할 일 칸: 다른 매장·본사 사람을 담당자로 정할 수 있게(2026-12-28). migration_work_tasks.sql 다음에 실행. 다시 실행해도 안전하다.
-- 담당자와 올린 사람은 그 매장 소속이 아니어도 자기 일을 보고(진행·완료) 고칠 수 있다.
drop policy if exists "work_tasks_select" on public.work_tasks;
create policy "work_tasks_select" on public.work_tasks for select to authenticated
  using (public.user_can_access_store(store_id) or assignee_id = auth.uid() or created_by = auth.uid());
drop policy if exists "work_tasks_update" on public.work_tasks;
create policy "work_tasks_update" on public.work_tasks for update to authenticated
  using (public.user_can_access_store(store_id) or assignee_id = auth.uid() or created_by = auth.uid())
  with check (public.user_can_access_store(store_id) or assignee_id = auth.uid() or created_by = auth.uid());
-- 반복 업무는 완료한 사람이 다음 회차를 대신 만든다(올린 사람 이름은 그대로) — 올린 사람 본인이 아니어도 만들 수 있어야 한다.
drop policy if exists "work_tasks_insert" on public.work_tasks;
create policy "work_tasks_insert" on public.work_tasks for insert to authenticated
  with check (public.user_can_access_store(store_id) or assignee_id = auth.uid());
