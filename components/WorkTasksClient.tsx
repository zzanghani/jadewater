"use client";

import { useMemo, useState, useTransition } from "react";
import AssigneeOptions from "@/components/AssigneeOptions";
import { useRouter } from "next/navigation";
import { assignWorkTask, createWorkTask, deleteWorkTask, setWorkTaskStatus } from "@/app/(app)/board/tasks/actions";
import TaskPasteImport from "@/components/TaskPasteImport";
import type { WorkTask, WorkTaskRepeat } from "@/lib/types";

type Member = { id: string; name: string; manager: boolean; group?: string };
type View = "mine" | "asked" | "all" | "done";

const REPEAT_LABEL: Record<WorkTaskRepeat, string> = { none: "반복 없음", weekly: "매주", monthly: "매월" };
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const shift = (date: string, days: number) => {
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
};
const diffDays = (a: string, b: string) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000);

// 기한을 사람 말로: 오늘 / 내일 / 3일 뒤 / 2일 지남
function dueText(due: string | null, today: string): { text: string; tone: "late" | "today" | "soon" | "none" } {
  if (!due) return { text: "기한 없음", tone: "none" };
  const n = diffDays(due, today);
  if (n < 0) return { text: `${md(due)} · ${-n}일 지남`, tone: "late" };
  if (n === 0) return { text: "오늘까지", tone: "today" };
  if (n === 1) return { text: "내일까지", tone: "soon" };
  return { text: `${md(due)}까지 · ${n}일 남음`, tone: "soon" };
}
const DUE_TONE = { late: "bg-red-50 text-red-700", today: "bg-amber-100 text-amber-800", soon: "bg-muted/40 text-muted", none: "bg-muted/20 text-muted" } as const;

export default function WorkTasksClient({ storeId, storeName, me, open, done, members, names, storeNames, today }: { storeId: string; storeName: string; me: { id: string; staff: boolean }; open: WorkTask[]; done: WorkTask[]; members: Member[]; names: Record<string, string>; storeNames?: Record<string, string>; today: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [view, setView] = useState<View>("mine");
  const [error, setError] = useState<string | null>(null);

  // 새 할 일
  const [title, setTitle] = useState("");
  const [assignee, setAssignee] = useState<string>("");
  const [due, setDue] = useState<string>("");
  const [repeat, setRepeat] = useState<WorkTaskRepeat>("none");
  // 완료 보고를 쓰는 중인 업무
  const [finishing, setFinishing] = useState<string | null>(null);
  const [doneNote, setDoneNote] = useState("");

  const run = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>, after?: () => void) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) return setError(r.error);
      after?.();
      router.refresh();
    });

  const name = (id: string | null) => (id ? (id === me.id ? "나" : (names[id] ?? "알 수 없음")) : "담당자 미정");
  const mine = open.filter((t) => t.assignee_id === me.id);
  const asked = open.filter((t) => t.created_by === me.id && t.assignee_id !== me.id);
  const late = open.filter((t) => t.due_date && t.due_date < today);
  const unassigned = open.filter((t) => !t.assignee_id);

  const shown = useMemo(() => {
    const base = view === "mine" ? mine : view === "asked" ? asked : view === "all" ? open : done;
    if (view === "done") return base;
    // 밀린 일 → 기한 가까운 순 → 기한 없는 일
    return [...base].sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999") || b.created_at.localeCompare(a.created_at));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, open, done, me.id]);

  const weekEnd = shift(today, (7 - new Date(`${today}T00:00:00Z`).getUTCDay()) % 7);
  const dueChips: [string, string][] = [["", "기한 없음"], [today, "오늘"], [shift(today, 1), "내일"], [weekEnd, "이번 주"]];
  const views: [View, string, number | null][] = [["mine", "내 할 일", mine.length], ["asked", "내가 시킨 일", asked.length], ["all", "전체", open.length], ["done", "완료", null]];
  // 직원·파트타이머는 담당자를 '미정' 또는 '나'로만 정할 수 있다(다른 사람 지정은 지점장).
  const assignable = me.staff ? members.filter((m) => m.id === me.id) : members;

  return (
    <div className="flex flex-col gap-4">
      {/* 새 할 일 — 한 줄이면 끝 */}
      <form
        className="rounded-2xl border border-border bg-card p-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          run(() => createWorkTask({ storeId, title, assigneeId: assignee || null, dueDate: due || null, repeat }), () => {
            setTitle("");
            setRepeat("none");
          });
        }}
      >
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm font-semibold">새 할 일</span>
          <span className="text-[11px] text-muted">{storeName}</span>
        </div>
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="예: 제빙기 AS 접수" className="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm" />
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
          <select value={assignee} onChange={(e) => setAssignee(e.target.value)} aria-label="담당자" className="h-9 rounded-xl border border-border bg-background px-2">
            <option value="">담당자 미정</option>
            <AssigneeOptions members={assignable} meId={me.id} />
          </select>
          {dueChips.map(([v, label]) => (
            <button key={label} type="button" onClick={() => setDue(v)} className={`h-9 rounded-full px-3 font-medium ${due === v ? "bg-foreground text-white" : "bg-muted/40 text-muted"}`}>
              {label}
            </button>
          ))}
          <input type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="기한 날짜" className="h-9 rounded-xl border border-border bg-background px-2" />
          <select value={repeat} onChange={(e) => setRepeat(e.target.value as WorkTaskRepeat)} aria-label="반복" className="h-9 rounded-xl border border-border bg-background px-2">
            {(Object.keys(REPEAT_LABEL) as WorkTaskRepeat[]).map((k) => (
              <option key={k} value={k}>
                {REPEAT_LABEL[k]}
              </option>
            ))}
          </select>
          <button type="submit" disabled={pending || !title.trim()} className="ml-auto h-9 rounded-xl bg-brand px-4 font-semibold text-white disabled:opacity-40">
            올리기
          </button>
        </div>
        {me.staff && <p className="mt-2 text-[10px] text-muted">담당자를 비워 두고 올리면 지점장이 담당자를 정해요.</p>}
      </form>

      <TaskPasteImport storeId={storeId} members={members} me={me} />

      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>}

      {/* 한눈에: 밀린 일 · 담당자 없는 일 */}
      {(late.length > 0 || unassigned.length > 0) && (
        <div className="flex flex-wrap gap-2 text-xs">
          {late.length > 0 && (
            <button type="button" onClick={() => setView("all")} className="rounded-full bg-red-50 px-3 py-1.5 font-semibold text-red-700">
              기한 지난 일 {late.length}건
            </button>
          )}
          {unassigned.length > 0 && (
            <button type="button" onClick={() => setView("all")} className="rounded-full bg-amber-50 px-3 py-1.5 font-semibold text-amber-800">
              담당자 없는 일 {unassigned.length}건
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-4 gap-1 rounded-xl bg-muted/30 p-1 text-xs">
        {views.map(([k, label, n]) => (
          <button key={k} type="button" onClick={() => setView(k)} className={`whitespace-nowrap rounded-lg px-1 py-2 font-medium ${view === k ? "bg-card text-foreground shadow-sm" : "text-muted"}`}>
            {label}
            {n ? <span className="ml-1 rounded-full bg-brand px-1.5 text-[10px] text-white">{n}</span> : null}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border py-8 text-center text-sm text-muted">
          {view === "mine" ? "맡은 일이 없어요." : view === "asked" ? "다른 사람에게 맡긴 일이 없어요." : view === "done" ? "아직 완료한 일이 없어요." : "올라온 일이 없어요."}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {shown.map((t) => {
            const d = dueText(t.due_date, today);
            const isDone = t.status === "done";
            const canDelete = t.created_by === me.id || !me.staff;
            return (
              <li key={t.id} className={`rounded-2xl border bg-card p-3 ${!isDone && d.tone === "late" ? "border-red-300" : "border-border"}`}>
                <div className="flex items-start gap-2.5">
                  {/* 상태: 요청 → 진행 중 (누를 때마다 바뀜). 완료는 오른쪽 버튼으로 */}
                  <button
                    type="button"
                    disabled={pending || isDone}
                    onClick={() => run(() => setWorkTaskStatus(t.id, t.status === "todo" ? "doing" : "todo"))}
                    aria-label={isDone ? "완료" : t.status === "doing" ? "진행 중 — 누르면 요청으로" : "요청 — 누르면 진행 중으로"}
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-[11px] font-bold ${isDone ? "border-green-500 bg-green-500 text-white" : t.status === "doing" ? "border-brand bg-brand/10 text-brand" : "border-border text-transparent"}`}
                  >
                    {isDone ? "✓" : "◐"}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className={`text-sm font-semibold leading-snug ${isDone ? "text-muted line-through" : ""}`}>{t.title}{t.store_id !== storeId && storeNames?.[t.store_id] ? <span className="ml-1.5 rounded-full bg-muted/40 px-1.5 py-0.5 align-middle text-[10px] font-medium text-muted">{storeNames[t.store_id]}</span> : null}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className={`rounded-full px-2 py-0.5 font-semibold ${t.assignee_id ? "bg-brand-light text-brand-dark" : "bg-amber-50 text-amber-800"}`}>{name(t.assignee_id)}</span>
                      {!isDone && <span className={`rounded-full px-2 py-0.5 font-medium ${DUE_TONE[d.tone]}`}>{d.text}</span>}
                      {!isDone && t.status === "doing" && <span className="rounded-full bg-brand/10 px-2 py-0.5 font-medium text-brand">진행 중</span>}
                      {t.repeat !== "none" && <span className="rounded-full bg-muted/40 px-2 py-0.5 text-muted">{REPEAT_LABEL[t.repeat]}</span>}
                      <span className="text-muted">{t.created_by === me.id ? "내가 올림" : `${names[t.created_by] ?? "알 수 없음"} 요청`}</span>
                    </div>
                    {isDone && (
                      <div className="mt-1.5 rounded-xl bg-green-50 px-2.5 py-1.5 text-xs text-green-900">
                        <b>{name(t.done_by)}</b> 완료{t.done_at ? ` · ${md(t.done_at.slice(0, 10))}` : ""}
                        {t.done_note && <div className="mt-0.5 whitespace-pre-wrap">{t.done_note}</div>}
                      </div>
                    )}
                  </div>
                  {!isDone ? (
                    <button type="button" disabled={pending} onClick={() => { setFinishing(finishing === t.id ? null : t.id); setDoneNote(""); }} className="h-8 shrink-0 rounded-xl bg-foreground px-3 text-xs font-semibold text-white disabled:opacity-40">
                      완료
                    </button>
                  ) : (
                    <button type="button" disabled={pending} onClick={() => run(() => setWorkTaskStatus(t.id, "todo"))} className="h-8 shrink-0 rounded-xl border border-border px-3 text-xs font-medium text-muted disabled:opacity-40">
                      다시 열기
                    </button>
                  )}
                </div>

                {finishing === t.id && (
                  <div className="mt-2 flex gap-1.5">
                    <input autoFocus value={doneNote} onChange={(e) => setDoneNote(e.target.value)} maxLength={500} placeholder="한 줄 보고 (예: 화요일 오전 기사 방문 예약함)" className="h-9 min-w-0 flex-1 rounded-xl border border-border bg-background px-3 text-xs" />
                    <button type="button" disabled={pending} onClick={() => run(() => setWorkTaskStatus(t.id, "done", doneNote), () => setFinishing(null))} className="h-9 shrink-0 rounded-xl bg-green-600 px-3 text-xs font-semibold text-white disabled:opacity-40">
                      완료 처리
                    </button>
                  </div>
                )}

                {!isDone && (
                  <div className="mt-2 flex items-center gap-2 border-t border-border/60 pt-2 text-[11px] text-muted">
                    {me.staff ? (
                      !t.assignee_id && (
                        <button type="button" disabled={pending} onClick={() => run(() => assignWorkTask(t.id, me.id))} className="font-semibold text-brand">
                          내가 할게요
                        </button>
                      )
                    ) : (
                      <label className="flex items-center gap-1">
                        담당자
                        <select value={t.assignee_id ?? ""} disabled={pending} onChange={(e) => run(() => assignWorkTask(t.id, e.target.value || null))} className="h-7 rounded-lg border border-border bg-background px-1.5">
                          <option value="">미정</option>
                          <AssigneeOptions members={members} meId={me.id} />
                        </select>
                      </label>
                    )}
                    {canDelete && (
                      <button type="button" disabled={pending} onClick={() => window.confirm("이 할 일을 지울까요?") && run(() => deleteWorkTask(t.id))} className="ml-auto">
                        지우기
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
