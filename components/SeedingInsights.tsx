"use client";

// 인플루언서 시딩 — 한눈에 보는 화면들: 단계별 현황 요약, 매장 비교 표, 전체 목록 표.
import { useMemo, useState } from "react";
import type { SeedingOverviewRow } from "@/app/(app)/seeding/actions";
import { COUNTRY, PLATFORM, PLATFORM_KEYS, STATUS_LABEL, STATUS_TONE, TRACK, fmtKrw, fmtNum, medianViewsOf } from "@/lib/seeding";
import type { SeedingCandidate, SeedingCandidateStatus } from "@/lib/types";

const TONE: Record<string, string> = {
  gray: "bg-gray-100 text-gray-600",
  blue: "bg-blue-50 text-blue-700",
  amber: "bg-amber-50 text-amber-700",
  green: "bg-green-50 text-green-700",
  red: "bg-red-50 text-red-700",
  purple: "bg-purple-50 text-purple-700",
};

const ago = (iso: string | null | undefined) => {
  if (!iso) return "-";
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "방금";
  if (m < 60) return `${m}분 전`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}시간 전`;
  return `${Math.floor(h / 24)}일 전`;
};
const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : "-");

const STEPS: { key: keyof Pick<SeedingOverviewRow, "found" | "dmSent" | "replied" | "agreed" | "visited" | "uploaded">; label: string }[] = [
  { key: "found", label: "찾음" },
  { key: "dmSent", label: "DM 발송" },
  { key: "replied", label: "답장" },
  { key: "agreed", label: "조건 합의" },
  { key: "visited", label: "방문" },
  { key: "uploaded", label: "업로드" },
];

export type TodoTab = "decide" | "candidates" | "progress";

/** 한 매장의 단계별 현황 — 찾음 → DM → 답장 → 합의 → 방문 → 업로드, 지금 할 일, 금액·조회수 */
export function SeedingSummary({ row, onTodo }: { row: SeedingOverviewRow; onTodo?: (tab: TodoTab) => void }) {
  const max = Math.max(1, row.dmSent);
  const todos: { tab: TodoTab; label: string; n: number; cls: string }[] = [
    { tab: "decide", label: "결정 대기", n: row.todoDecide, cls: "bg-purple-50 text-purple-800" },
    { tab: "candidates", label: "발송 전 확인", n: row.todoConfirm, cls: "bg-amber-50 text-amber-800" },
    { tab: "candidates", label: "새 후보 검토", n: row.todoReview, cls: "bg-blue-50 text-blue-800" },
    { tab: "progress", label: "업로드 대기", n: row.uploadWaiting, cls: "bg-green-50 text-green-800" },
  ];
  const active = todos.filter((t) => t.n > 0);
  return (
    <section className="rounded-2xl border border-border bg-card p-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">전체 현황</h3>
        <span className="text-[10px] text-muted">시작부터 지금까지 누적 · 최근 활동 {ago(row.lastActivity)}</span>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-1.5 md:grid-cols-6">
        {STEPS.map((s, i) => {
          const v = row[s.key];
          const prev = i > 0 ? row[STEPS[i - 1].key] : 0;
          // 찾음은 걸러내기 전 전체라 막대 기준에서 뺀다(DM 발송을 100%로).
          const w = s.key === "found" ? 100 : Math.min(100, Math.round((v / max) * 100));
          return (
            <div key={s.key} className="rounded-xl bg-muted/30 p-2">
              <div className="text-[10px] text-muted">{s.label}</div>
              <div className="text-lg font-bold leading-tight">{v.toLocaleString("ko-KR")}<span className="ml-0.5 text-[10px] font-normal text-muted">명</span></div>
              <div className="mt-1 h-1 rounded-full bg-black/5">
                <div className={`h-1 rounded-full ${s.key === "found" ? "bg-gray-300" : "bg-brand"}`} style={{ width: `${w}%` }} />
              </div>
              <div className="mt-1 text-[10px] text-muted">{i === 0 ? "작업기가 찾은 전체" : `앞 단계의 ${pct(v, prev)}`}</div>
            </div>
          );
        })}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1.5 text-xs md:grid-cols-4">
        <div className="rounded-xl bg-muted/30 p-2">
          <div className="text-[10px] text-muted">지원 금액 (업로드된 건)</div>
          <div className="font-semibold">{fmtKrw(row.spentKrw)}</div>
          <div className="text-[10px] text-muted">식사권 + 고정 보수 + 조회수 보너스</div>
        </div>
        <div className="rounded-xl bg-muted/30 p-2">
          <div className="text-[10px] text-muted">예정 금액 (진행 확정 · 업로드 전)</div>
          <div className="font-semibold">{fmtKrw(row.plannedKrw)}</div>
          <div className="text-[10px] text-muted">식사권 + 고정 보수, 보너스 제외</div>
        </div>
        <div className="rounded-xl bg-muted/30 p-2">
          <div className="text-[10px] text-muted">게시물 조회수 합</div>
          <div className="font-semibold">{row.views > 0 ? `${fmtNum(row.views)}회` : "-"}</div>
          <div className="text-[10px] text-muted">업로드 확인 때 적은 숫자 기준</div>
        </div>
        <div className="rounded-xl bg-muted/30 p-2">
          <div className="text-[10px] text-muted">조회 1,000회당 비용</div>
          <div className="font-semibold">{row.views > 0 ? fmtKrw((row.spentKrw / row.views) * 1000) : "-"}</div>
          <div className="text-[10px] text-muted">지원 금액 ÷ 조회수</div>
        </div>
      </div>
      {active.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-muted">지금 할 일</span>
          {active.map((t) => (
            <button key={t.label} type="button" onClick={() => onTodo?.(t.tab)} className={`rounded-full px-2.5 py-1 font-semibold ${t.cls}`}>
              {t.label} {t.n}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

/** 매장 전체 비교 — 매장마다 한 줄. 줄을 누르면 그 매장으로 들어간다. */
export function SeedingStoreCompare({ rows, stores, onPick }: { rows: SeedingOverviewRow[]; stores: { id: string; name: string }[]; onPick: (storeId: string) => void }) {
  const name = (id: string) => (stores.find((s) => s.id === id)?.name ?? "매장").replace(/^제이드앤워터\s*/, "");
  const sum = (k: keyof SeedingOverviewRow) => rows.reduce((a, r) => a + (typeof r[k] === "number" ? (r[k] as number) : 0), 0);
  const todo = (r: SeedingOverviewRow) => r.todoDecide + r.todoConfirm + r.todoReview;
  const th = "whitespace-nowrap px-2 py-2 text-right font-medium";
  const td = "whitespace-nowrap px-2 py-2 text-right tabular-nums";
  return (
    <section className="rounded-2xl border border-border bg-card p-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">매장 전체 비교</h3>
        <span className="text-[10px] text-muted">줄을 누르면 그 매장 화면으로 들어가요</span>
      </div>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[720px] text-xs">
          <thead className="text-muted">
            <tr className="border-b border-border">
              <th className="px-2 py-2 text-left font-medium">매장</th>
              <th className={th}>할 일</th>
              <th className={th}>찾음</th>
              <th className={th}>DM 발송</th>
              <th className={th}>답장</th>
              <th className={th}>합의</th>
              <th className={th}>방문</th>
              <th className={th}>업로드</th>
              <th className={th}>지원 금액</th>
              <th className={th}>조회수</th>
              <th className={th}>최근 활동</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.storeId} onClick={() => onPick(r.storeId)} className="cursor-pointer border-b border-border/60 hover:bg-muted/20">
                <td className="whitespace-nowrap px-2 py-2 text-left font-semibold">
                  {name(r.storeId)}
                  {!r.enabled && <span className="ml-1 rounded bg-gray-100 px-1 text-[9px] font-normal text-gray-500">꺼짐</span>}
                </td>
                <td className={td}>
                  {todo(r) > 0 ? (
                    <span className="rounded-full bg-brand px-1.5 py-0.5 text-[10px] font-semibold text-white" title={`결정 대기 ${r.todoDecide} · 발송 전 확인 ${r.todoConfirm} · 새 후보 ${r.todoReview}`}>
                      {todo(r)}
                    </span>
                  ) : (
                    <span className="text-muted">-</span>
                  )}
                </td>
                <td className={`${td} text-muted`}>{r.found.toLocaleString("ko-KR")}</td>
                <td className={td}>{r.dmSent.toLocaleString("ko-KR")}</td>
                <td className={td}>
                  {r.replied.toLocaleString("ko-KR")} <span className="text-[10px] text-muted">{pct(r.replied, r.dmSent)}</span>
                </td>
                <td className={td}>{r.agreed}</td>
                <td className={td}>{r.visited}</td>
                <td className={`${td} font-semibold`}>{r.uploaded}</td>
                <td className={td}>{r.spentKrw > 0 ? fmtKrw(r.spentKrw) : "-"}</td>
                <td className={td}>{r.views > 0 ? `${fmtNum(r.views)}회` : "-"}</td>
                <td className={`${td} text-muted`}>{ago(r.lastActivity)}</td>
              </tr>
            ))}
            {rows.length > 1 && (
              <tr className="font-semibold">
                <td className="px-2 py-2 text-left">합계</td>
                <td className={td}>{rows.reduce((a, r) => a + todo(r), 0) || "-"}</td>
                <td className={`${td} text-muted`}>{sum("found").toLocaleString("ko-KR")}</td>
                <td className={td}>{sum("dmSent").toLocaleString("ko-KR")}</td>
                <td className={td}>
                  {sum("replied").toLocaleString("ko-KR")} <span className="text-[10px] font-normal text-muted">{pct(sum("replied"), sum("dmSent"))}</span>
                </td>
                <td className={td}>{sum("agreed")}</td>
                <td className={td}>{sum("visited")}</td>
                <td className={td}>{sum("uploaded")}</td>
                <td className={td}>{sum("spentKrw") > 0 ? fmtKrw(sum("spentKrw")) : "-"}</td>
                <td className={td}>{sum("views") > 0 ? `${fmtNum(sum("views"))}회` : "-"}</td>
                <td className={td} />
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[10px] text-muted">할 일 = 결정 대기 + 발송 전 확인 + 새 후보 검토. 답장 옆 %는 DM 보낸 사람 중 답한 비율입니다.</p>
    </section>
  );
}

type Group = "all" | "review" | "talk" | "confirmed" | "ended";
const GROUPS: { key: Group; label: string; statuses: SeedingCandidateStatus[] | null }[] = [
  { key: "all", label: "전체", statuses: null },
  { key: "review", label: "후보·발송 대기", statuses: ["found", "dm_approved"] },
  { key: "talk", label: "대화 중", statuses: ["dm_sent", "negotiating", "agreed", "scheduled"] },
  { key: "confirmed", label: "확정·완료", statuses: ["approved", "done"] },
  { key: "ended", label: "끝남", statuses: ["declined", "rejected", "no_reply", "failed"] },
];
type SortKey = "name" | "status" | "followers" | "avg" | "median" | "score" | "visit" | "views" | "recent";
const STATUS_ORDER: SeedingCandidateStatus[] = ["scheduled", "agreed", "negotiating", "approved", "dm_sent", "dm_approved", "found", "done", "no_reply", "declined", "failed", "rejected"];

/** 전체 목록 표 — 한 화면에서 여러 명을 비교. 머리글을 누르면 정렬, 줄을 누르면 상세. */
export function SeedingTable({ rows, onOpen }: { rows: SeedingCandidate[]; onOpen: (id: string) => void }) {
  const [group, setGroup] = useState<Group>("all");
  const [platform, setPlatform] = useState("");
  const [track, setTrack] = useState<"" | "rookie" | "creator">("");
  const [country, setCountry] = useState("");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "recent", dir: -1 });

  const countries = useMemo(() => [...new Set(rows.map((r) => (r.country ?? "").toUpperCase()).filter(Boolean))].sort(), [rows]);
  const shown = useMemo(() => {
    const g = GROUPS.find((x) => x.key === group)!;
    const needle = q.trim().toLowerCase();
    const val = (c: SeedingCandidate): number | string => {
      switch (sort.key) {
        case "name": return (c.display_name || c.ig_handle).toLowerCase();
        case "status": return STATUS_ORDER.indexOf(c.status);
        case "followers": return c.followers ?? -1;
        case "avg": return c.avg_reel_views ?? -1;
        case "median": return medianViewsOf(c) ?? -1;
        case "score": return c.score ?? -1;
        case "visit": return c.visit_at ? new Date(c.visit_at).getTime() : -1;
        case "views": return c.upload_views ?? -1;
        default: return new Date(c.last_message_at ?? c.updated_at).getTime();
      }
    };
    return rows
      .filter((c) => (!g.statuses || g.statuses.includes(c.status)) && (!track || c.track === track) && (!platform || c.platform === platform) && (!country || (c.country ?? "").toUpperCase() === country))
      .filter((c) => !needle || `${c.ig_handle} ${c.display_name ?? ""} ${c.bio ?? ""}`.toLowerCase().includes(needle))
      .sort((a, b) => {
        const x = val(a), y = val(b);
        return (x < y ? -1 : x > y ? 1 : 0) * sort.dir;
      });
  }, [rows, group, platform, country, q, sort, track]);

  const head = (k: SortKey, label: string, left?: boolean) => (
    <th key={k} className={`whitespace-nowrap px-2 py-2 font-medium ${left ? "text-left" : "text-right"}`}>
      <button type="button" onClick={() => setSort((s) => (s.key === k ? { key: k, dir: s.dir === 1 ? -1 : 1 } : { key: k, dir: k === "name" || k === "status" ? 1 : -1 }))} className={sort.key === k ? "text-foreground" : ""}>
        {label}
        {sort.key === k ? (sort.dir === 1 ? " ▲" : " ▼") : ""}
      </button>
    </th>
  );
  const td = "whitespace-nowrap px-2 py-2 text-right tabular-nums";
  const sel = "h-9 rounded-xl border border-border bg-background px-2 text-xs";
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-1 overflow-x-auto text-xs">
        {GROUPS.map((g) => {
          const n = g.statuses ? rows.filter((c) => g.statuses!.includes(c.status)).length : rows.length;
          return (
            <button key={g.key} type="button" onClick={() => setGroup(g.key)} className={`whitespace-nowrap rounded-full px-3 py-1 ${group === g.key ? "bg-foreground text-white" : "bg-muted/40 text-muted"}`}>
              {g.label} {n}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="아이디·이름·소개글 검색" className={`${sel} min-w-0 flex-1`} />
        <select value={track} onChange={(e) => setTrack(e.target.value as "" | "rookie" | "creator")} className={sel}>
          <option value="">루키·크리에이터 전체</option>
          <option value="creator">크리에이터만 ({rows.filter((r) => r.track === "creator").length})</option>
          <option value="rookie">루키만 ({rows.filter((r) => r.track === "rookie").length})</option>
        </select>
        <select value={platform} onChange={(e) => setPlatform(e.target.value)} className={sel}>
          <option value="">플랫폼 전체</option>
          {PLATFORM_KEYS.map((p) => <option key={p} value={p}>{PLATFORM[p].label}</option>)}
        </select>
        <select value={country} onChange={(e) => setCountry(e.target.value)} className={sel}>
          <option value="">나라 전체</option>
          {countries.map((c) => <option key={c} value={c}>{COUNTRY[c]?.flag ?? ""} {COUNTRY[c]?.name ?? c}</option>)}
        </select>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full min-w-[760px] text-xs">
          <thead className="text-muted">
            <tr className="border-b border-border">
              {head("name", "계정", true)}
              {head("status", "상태", true)}
              {head("followers", "팔로워")}
              {head("avg", "평균 조회")}
              {head("median", "중앙값")}
              {head("score", "점수")}
              {head("visit", "방문")}
              {head("views", "게시물 조회")}
              {head("recent", "최근 활동")}
            </tr>
          </thead>
          <tbody>
            {shown.map((c) => (
              <tr key={c.id} onClick={() => onOpen(c.id)} className="cursor-pointer border-b border-border/60 last:border-0 hover:bg-muted/20">
                <td className="max-w-[220px] px-2 py-2 text-left">
                  <div className="flex items-center gap-1.5">
                    <span className={`shrink-0 rounded px-1 py-0.5 text-[9px] font-bold ${PLATFORM[c.platform]?.color ?? ""}`}>{PLATFORM[c.platform]?.short ?? c.platform}</span>
                    {c.track && <span className={`shrink-0 rounded px-1 py-0.5 text-[9px] font-bold ${TRACK[c.track].color}`}>{TRACK[c.track].label}</span>}
                    <span className="shrink-0">{COUNTRY[(c.country ?? "").toUpperCase()]?.flag ?? "🌐"}</span>
                    <span className="truncate font-semibold">{c.platform === "xiaohongshu" ? c.display_name || c.ig_handle : `@${c.ig_handle}`}</span>
                  </div>
                  {c.resident_hint && <div className="mt-0.5 truncate text-[10px] text-brand-dark">{c.resident_hint}</div>}
                </td>
                <td className="whitespace-nowrap px-2 py-2 text-left">
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${TONE[STATUS_TONE[c.status]]}`}>{STATUS_LABEL[c.status]}</span>
                  {c.worker_note && <div className="mt-0.5 max-w-[140px] truncate text-[10px] text-red-600" title={c.worker_note}>{c.worker_note}</div>}
                </td>
                <td className={td}>{fmtNum(c.followers)}</td>
                <td className={td}>{fmtNum(c.avg_reel_views)}</td>
                <td className={td}>{fmtNum(medianViewsOf(c))}</td>
                <td className={`${td} text-muted`}>{c.score != null ? Math.round(c.score) : "-"}</td>
                <td className={td}>{c.visit_at ? new Date(c.visit_at).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric" }) : "-"}{c.visited_at ? " ✓" : ""}</td>
                <td className={td}>{c.upload_views != null ? `${fmtNum(c.upload_views)}회` : c.uploaded_at ? "올림" : "-"}</td>
                <td className={`${td} text-muted`}>{ago(c.last_message_at ?? c.updated_at)}</td>
              </tr>
            ))}
            {shown.length === 0 && (
              <tr>
                <td colSpan={9} className="px-3 py-6 text-center text-sm text-muted">조건에 맞는 사람이 없어요.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="text-[10px] text-muted">
        {shown.length}명 표시 · 머리글을 누르면 정렬, 줄을 누르면 상세 화면이 열려요.{rows.length >= 300 ? " 최근에 움직인 300명까지만 보여줍니다." : ""}
      </p>
    </div>
  );
}
