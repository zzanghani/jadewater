"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { sendPush } from "@/lib/webpush";
import { shiftDateString } from "@/lib/date";
import type { WorkTaskRepeat, WorkTaskStatus } from "@/lib/types";

type Result = { ok: true } | { ok: false; error: string };
type Client = Awaited<ReturnType<typeof createClient>>;

async function me(supabase: Client) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from("profiles").select("id, name, role, store_id, department, status").eq("id", user.id).single();
  if (!profile || profile.status !== "approved") return null;
  // 직원(staff) 계정 = 매장에 속한 직원·파트타이머. 담당자는 자기 자신까지만 정할 수 있다.
  const isStaff = !profile.department && !!profile.store_id && profile.role === "staff";
  return { ...profile, isStaff };
}

// 알림은 부가 기능 — 실패해도 업무 저장은 그대로 끝난다.
async function push(supabase: Client, userId: string, payload: { title: string; body: string; url: string }) {
  try {
    const { data: subs } = await supabase.rpc("get_push_subscriptions_for_user", { p_user_id: userId });
    if (!subs?.length) return;
    const expired: string[] = [];
    await Promise.all(
      subs.map(async (s) => {
        const r = await sendPush({ endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth }, payload);
        if (r.expired) expired.push(s.id);
      })
    );
    if (expired.length > 0) await supabase.from("push_subscriptions").delete().in("id", expired);
  } catch (err) {
    console.error("[work_tasks] 알림 발송 중 오류", err);
  }
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const dueLabel = (d: string | null) => (d ? ` · ${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}까지` : "");

export async function createWorkTask(input: { storeId: string; title: string; assigneeId: string | null; dueDate: string | null; repeat: WorkTaskRepeat; note?: string | null }): Promise<Result> {
  const supabase = await createClient();
  const who = await me(supabase);
  if (!who) return { ok: false, error: "로그인이 필요해요." };
  const title = input.title.trim();
  if (!title) return { ok: false, error: "할 일을 적어 주세요." };
  if (title.length > 200) return { ok: false, error: "200자 안으로 줄여 주세요." };
  const due = input.dueDate && DATE.test(input.dueDate) ? input.dueDate : null;
  const repeat: WorkTaskRepeat = input.repeat === "weekly" || input.repeat === "monthly" ? input.repeat : "none";
  if (repeat !== "none" && !due) return { ok: false, error: "반복 업무는 첫 기한을 정해 주세요." };
  // 직원·파트타이머는 올릴 수 있지만, 다른 사람을 담당자로 정하는 건 지점장이 한다.
  const assignee = who.isStaff && input.assigneeId && input.assigneeId !== who.id ? null : input.assigneeId || null;
  const { error } = await supabase.from("work_tasks").insert({
    store_id: input.storeId,
    title,
    note: input.note?.trim() || null,
    assignee_id: assignee,
    created_by: who.id,
    due_date: due,
    repeat,
  });
  if (error) return { ok: false, error: error.message };
  if (assignee && assignee !== who.id) await push(supabase, assignee, { title: `새 할 일 — ${who.name}`, body: `${title}${dueLabel(due)}`, url: "/board/tasks" });
  revalidatePath("/board/tasks");
  return { ok: true };
}

export async function assignWorkTask(id: string, assigneeId: string | null): Promise<Result> {
  const supabase = await createClient();
  const who = await me(supabase);
  if (!who) return { ok: false, error: "로그인이 필요해요." };
  if (who.isStaff && assigneeId && assigneeId !== who.id) return { ok: false, error: "다른 사람을 담당자로 정하는 건 지점장만 할 수 있어요." };
  const { data: t } = await supabase.from("work_tasks").select("title, due_date, assignee_id").eq("id", id).maybeSingle();
  if (!t) return { ok: false, error: "업무를 찾지 못했어요." };
  if (who.isStaff && t.assignee_id && t.assignee_id !== who.id) return { ok: false, error: "이미 담당자가 있는 업무예요." };
  const { error } = await supabase.from("work_tasks").update({ assignee_id: assigneeId, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return { ok: false, error: error.message };
  if (assigneeId && assigneeId !== who.id) await push(supabase, assigneeId, { title: `새 할 일 — ${who.name}`, body: `${t.title}${dueLabel(t.due_date)}`, url: "/board/tasks" });
  revalidatePath("/board/tasks");
  return { ok: true };
}

export async function setWorkTaskStatus(id: string, status: WorkTaskStatus, doneNote?: string | null): Promise<Result> {
  const supabase = await createClient();
  const who = await me(supabase);
  if (!who) return { ok: false, error: "로그인이 필요해요." };
  const { data: t } = await supabase.from("work_tasks").select("*").eq("id", id).maybeSingle();
  if (!t) return { ok: false, error: "업무를 찾지 못했어요." };
  const now = new Date().toISOString();
  const done = status === "done";
  const { error } = await supabase
    .from("work_tasks")
    .update({ status, done_note: done ? doneNote?.trim().slice(0, 500) || null : null, done_at: done ? now : null, done_by: done ? who.id : null, updated_at: now })
    .eq("id", id);
  if (error) return { ok: false, error: error.message };
  if (done && t.status !== "done") {
    // 반복 업무는 다음 회차를 바로 만들어 둔다(같은 담당자, 기한만 한 주/한 달 뒤).
    if (t.repeat !== "none" && t.due_date) {
      const next = t.repeat === "weekly" ? shiftDateString(t.due_date, 7) : nextMonth(t.due_date);
      await supabase.from("work_tasks").insert({ store_id: t.store_id, title: t.title, note: t.note, assignee_id: t.assignee_id, created_by: t.created_by, due_date: next, repeat: t.repeat });
    }
    if (t.created_by !== who.id) await push(supabase, t.created_by, { title: `완료 — ${who.name}`, body: `${t.title}${doneNote?.trim() ? ` · ${doneNote.trim()}` : ""}`, url: "/board/tasks" });
  }
  revalidatePath("/board/tasks");
  return { ok: true };
}

function nextMonth(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return `${ny}-${String(nm).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

export async function deleteWorkTask(id: string): Promise<Result> {
  const supabase = await createClient();
  const who = await me(supabase);
  if (!who) return { ok: false, error: "로그인이 필요해요." };
  const { data, error } = await supabase.from("work_tasks").delete().eq("id", id).select("id");
  if (error) return { ok: false, error: error.message };
  if (!data?.length) return { ok: false, error: "올린 사람이나 지점장만 지울 수 있어요." };
  revalidatePath("/board/tasks");
  return { ok: true };
}
