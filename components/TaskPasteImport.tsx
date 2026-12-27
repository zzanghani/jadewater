"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createWorkTasksBulk, extractTasksFromChat } from "@/app/(app)/board/tasks/actions";

type Row = { key: number; on: boolean; title: string; assigneeId: string; dueDate: string; who: string | null };

// 카톡 대화를 붙여 넣으면 AI가 할 일을 뽑아 준다 → 고르고 고친 뒤 한 번에 올린다.
export default function TaskPasteImport({ storeId, members, me }: { storeId: string; members: { id: string; name: string }[]; me: { id: string; staff: boolean } }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);

  const assignable = me.staff ? members.filter((m) => m.id === me.id) : members;
  const picked = (rows ?? []).filter((r) => r.on && r.title.trim());
  const patch = (key: number, p: Partial<Row>) => setRows((prev) => (prev ?? []).map((r) => (r.key === key ? { ...r, ...p } : r)));

  const extract = () =>
    start(async () => {
      setError(null);
      setDone(null);
      const r = await extractTasksFromChat(storeId, text);
      if (!r.ok) return setError(r.error);
      setRows(r.items.map((t, i) => ({ key: i, on: true, title: t.title, assigneeId: t.assigneeId && assignable.some((m) => m.id === t.assigneeId) ? t.assigneeId : "", dueDate: t.dueDate ?? "", who: t.who })));
    });
  const save = () =>
    start(async () => {
      setError(null);
      const r = await createWorkTasksBulk(storeId, picked.map((p) => ({ title: p.title, assigneeId: p.assigneeId || null, dueDate: p.dueDate || null })));
      if (!r.ok) return setError(r.error);
      setDone(r.count);
      setRows(null);
      setText("");
      router.refresh();
    });

  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="flex w-full items-center justify-between rounded-2xl border border-dashed border-border bg-card px-3 py-2.5 text-left text-xs">
        <span>
          <b>💬 카톡 대화 붙여넣기</b>
          <span className="ml-1.5 text-muted">단톡방 대화를 붙이면 할 일로 뽑아 드려요</span>
        </span>
        <span className="text-muted">열기</span>
      </button>
    );

  return (
    <section className="rounded-2xl border border-border bg-card p-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold">💬 카톡 대화 붙여넣기</h2>
        <button type="button" onClick={() => setOpen(false)} className="text-[11px] text-muted">
          닫기
        </button>
      </div>
      <p className="mt-1 text-[11px] leading-relaxed text-muted">단톡방에서 대화를 길게 눌러 복사한 뒤 여기에 붙이세요. AI가 해야 할 일만 골라 줍니다. 바로 올라가지 않고, 아래에서 확인한 것만 올라갑니다. 붙여 넣은 대화는 저장하지 않아요.</p>

      {rows === null ? (
        <>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} maxLength={12000} placeholder={"예)\n[점장] 내일까지 냉장고 온도 기록지 새로 뽑아서 붙여주세요\n[민수] 네 제가 할게요\n[점장] 금요일 단체 20명 예약 세팅은 지영씨가 확인 부탁"} className="mt-2 w-full rounded-xl border border-border bg-background px-3 py-2 text-xs leading-relaxed" />
          <div className="mt-2 flex items-center justify-between">
            <span className="text-[10px] text-muted">{text.length.toLocaleString()} / 12,000자</span>
            <button type="button" disabled={pending || text.trim().length < 10} onClick={extract} className="h-9 rounded-xl bg-brand px-4 text-xs font-semibold text-white disabled:opacity-40">
              {pending ? "읽는 중…" : "할 일 뽑기"}
            </button>
          </div>
        </>
      ) : rows.length === 0 ? (
        <div className="mt-3 rounded-xl bg-muted/20 px-3 py-4 text-center text-xs text-muted">
          이 대화에서는 해야 할 일을 찾지 못했어요.
          <button type="button" onClick={() => setRows(null)} className="ml-2 font-semibold text-foreground underline">
            다시 붙이기
          </button>
        </div>
      ) : (
        <>
          <ul className="mt-2 flex flex-col gap-1.5">
            {rows.map((r) => (
              <li key={r.key} className={`rounded-xl border p-2 ${r.on ? "border-brand/40 bg-brand/5" : "border-border opacity-60"}`}>
                <div className="flex items-start gap-2">
                  <input type="checkbox" checked={r.on} onChange={(e) => patch(r.key, { on: e.target.checked })} aria-label="올릴 일로 고르기" className="mt-2 h-4 w-4 shrink-0" />
                  <input value={r.title} onChange={(e) => patch(r.key, { title: e.target.value })} maxLength={200} aria-label="할 일" className="h-8 min-w-0 flex-1 rounded-lg border border-border bg-background px-2 text-xs" />
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 pl-6">
                  <select value={r.assigneeId} onChange={(e) => patch(r.key, { assigneeId: e.target.value })} aria-label="담당자" className="h-8 rounded-lg border border-border bg-background px-2 text-[11px]">
                    <option value="">담당자 미정</option>
                    {assignable.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.id === me.id ? `나 (${m.name})` : m.name}
                      </option>
                    ))}
                  </select>
                  <input type="date" value={r.dueDate} onChange={(e) => patch(r.key, { dueDate: e.target.value })} aria-label="기한" className="h-8 rounded-lg border border-border bg-background px-2 text-[11px]" />
                  {r.who && !r.assigneeId && <span className="text-[10px] text-amber-700">대화에서는 “{r.who}” — 담당자를 골라 주세요</span>}
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex items-center justify-between">
            <button type="button" onClick={() => setRows(null)} className="text-[11px] text-muted underline">
              다시 붙이기
            </button>
            <button type="button" disabled={pending || picked.length === 0} onClick={save} className="h-9 rounded-xl bg-brand px-4 text-xs font-semibold text-white disabled:opacity-40">
              {pending ? "올리는 중…" : `고른 ${picked.length}건 올리기`}
            </button>
          </div>
        </>
      )}
      {error && <p className="mt-2 text-[11px] text-red-600">{error}</p>}
      {done !== null && <p className="mt-2 text-[11px] font-semibold text-emerald-700">할 일 {done}건을 올렸어요.</p>}
    </section>
  );
}
