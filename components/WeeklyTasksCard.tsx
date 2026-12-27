import Link from "next/link";
import type { createClient } from "@/lib/supabase/server";
import { shiftDateString } from "@/lib/date";

type Client = Awaited<ReturnType<typeof createClient>>;
const md = (iso: string) => {
  const d = new Date(new Date(iso).getTime() + 9 * 3_600_000);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
};

// 주간보고에 자동으로 붙는 칸 — 그 주에 '할 일'에서 끝낸 일과, 아직 밀려 있는 일.
// 지점장이 따로 옮겨 적지 않아도 한 주의 업무 기록이 보고서에 남는다.
export default async function WeeklyTasksCard({ supabase, storeId, weekStart }: { supabase: Client; storeId: string; weekStart: string }) {
  const from = `${weekStart}T00:00:00+09:00`;
  const to = `${shiftDateString(weekStart, 7)}T00:00:00+09:00`;
  const weekEnd = shiftDateString(weekStart, 6);
  const [{ data: done }, { data: late }] = await Promise.all([
    supabase.from("work_tasks").select("id, title, done_note, done_at, done_by, assignee_id").eq("store_id", storeId).eq("status", "done").gte("done_at", from).lt("done_at", to).order("done_at", { ascending: true }).limit(100),
    // 그 주가 끝날 때까지 기한이 지났는데 아직 안 끝난 일
    supabase.from("work_tasks").select("id, title, due_date, assignee_id").eq("store_id", storeId).neq("status", "done").lte("due_date", weekEnd).order("due_date", { ascending: true }).limit(50),
  ]);
  const ids = [...new Set([...(done ?? []).map((t) => t.done_by ?? t.assignee_id), ...(late ?? []).map((t) => t.assignee_id)].filter((x): x is string => !!x))];
  const { data: people } = ids.length > 0 ? await supabase.from("profiles").select("id, name").in("id", ids) : { data: [] as { id: string; name: string }[] };
  const name = new Map((people ?? []).map((p) => [p.id, p.name]));

  return (
    <section className="rounded-2xl border border-border bg-card p-4">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="flex items-center gap-1.5 text-sm font-bold">✅ 이번 주 업무</h2>
        <Link href="/board/tasks" className="text-[11px] font-medium text-muted underline-offset-2 hover:underline">
          할 일에서 자동 연결
        </Link>
      </div>
      <div className="mb-3 grid grid-cols-2 gap-2 text-center">
        <div className="rounded-xl bg-emerald-50 py-2">
          <div className="text-lg font-bold text-emerald-700">{(done ?? []).length}</div>
          <div className="text-[11px] text-emerald-800">끝낸 일</div>
        </div>
        <div className={`rounded-xl py-2 ${(late ?? []).length > 0 ? "bg-red-50" : "bg-muted/20"}`}>
          <div className={`text-lg font-bold ${(late ?? []).length > 0 ? "text-red-700" : "text-muted"}`}>{(late ?? []).length}</div>
          <div className={`text-[11px] ${(late ?? []).length > 0 ? "text-red-800" : "text-muted"}`}>기한 지난 일</div>
        </div>
      </div>
      {(done ?? []).length === 0 && (late ?? []).length === 0 ? (
        <p className="text-sm text-muted">이 주에 기록된 할 일이 없습니다.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {(done ?? []).length > 0 && (
            <ol className="flex flex-col gap-1.5">
              {(done ?? []).map((t) => (
                <li key={t.id} className="text-sm">
                  <div className="flex gap-2">
                    <span className="shrink-0 text-emerald-600">✓</span>
                    <span className="min-w-0 flex-1">{t.title}</span>
                    <span className="shrink-0 text-[11px] text-muted">
                      {name.get(t.done_by ?? t.assignee_id ?? "") ?? ""} {t.done_at ? md(t.done_at) : ""}
                    </span>
                  </div>
                  {t.done_note && <p className="ml-5 mt-0.5 whitespace-pre-wrap text-xs text-muted">└ {t.done_note}</p>}
                </li>
              ))}
            </ol>
          )}
          {(late ?? []).length > 0 && (
            <div>
              <div className="mb-1 text-xs font-semibold text-red-700">아직 안 끝난 일</div>
              <ol className="flex flex-col gap-1">
                {(late ?? []).map((t) => (
                  <li key={t.id} className="flex gap-2 text-sm">
                    <span className="shrink-0 text-red-500">!</span>
                    <span className="min-w-0 flex-1">{t.title}</span>
                    <span className="shrink-0 text-[11px] text-muted">
                      {t.assignee_id ? (name.get(t.assignee_id) ?? "") : "담당자 미정"} · {t.due_date ? `${Number(t.due_date.slice(5, 7))}/${Number(t.due_date.slice(8, 10))}까지` : ""}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
