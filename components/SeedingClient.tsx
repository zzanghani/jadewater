"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useTransition } from "react";
import { assignTarget, cancelDm, confirmDm, createTarget, prepareDmDraft, decideCandidate, loadMessages, loadSeeding, markNoShow, markUploaded, markVisited, cancelManagerMessage, previewManagerMessage, queueManagerMessage, reviewCandidates, loadSeedingOverview, saveSeedingSettings, setTargetStatus, type LeadStat, type SeedingData, type SeedingOverviewRow, type SettingsInput } from "@/app/(app)/seeding/actions";
import { SeedingStoreCompare, SeedingSummary, SeedingTable } from "@/components/SeedingInsights";
import { COUNTRY, LANG_NAME, PLATFORM, TRACK, trackBar, PLATFORM_KEYS, SCOPE_LABEL, bonusFor, bonusLabel, STATUS_LABEL, STATUS_TONE, COUNTRY_CHOICE_KEYS, TARGET_COUNTRIES, daysUntil, fmtKrw, fmtNum, planFor, urgency, ymd, type Plan, type Urgency } from "@/lib/seeding";
import { upcomingHolidays } from "@/lib/seedingHolidays";
import type { SeedingCandidate, SeedingCandidateStatus, SeedingMessage, SeedingTarget, SeedingTerms } from "@/lib/types";

type StoreOpt = { id: string; name: string };
type Tab = "decide" | "candidates" | "progress" | "all" | "plan" | "settings";
const ALL = "__all__";
// 카드·표 어디서든 한 사람의 상세 화면을 연다.
const OpenDetail = createContext<(id: string) => void>(() => {});
const todayYmd = () => ymd(new Date());
const fmtYmd = (d: string) => {
  const dt = new Date(`${d}T00:00:00+09:00`);
  return `${dt.getMonth() + 1}/${dt.getDate()}(${"일월화수목금토"[dt.getDay()]})`;
};
const URG_CLASS: Record<Urgency, string> = { past: "bg-red-50 text-red-700", now: "bg-amber-100 text-amber-800", soon: "bg-amber-50 text-amber-700", ok: "bg-green-50 text-green-700" };
const URG_LABEL: Record<Urgency, string> = { past: "지남", now: "임박", soon: "곧", ok: "여유" };

const TONE_CLASS: Record<string, string> = {
  gray: "bg-gray-100 text-gray-600",
  blue: "bg-blue-50 text-blue-700",
  amber: "bg-amber-50 text-amber-700",
  green: "bg-green-50 text-green-700",
  red: "bg-red-50 text-red-700",
  purple: "bg-purple-50 text-purple-700",
};

const fmtDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", weekday: "short", hour: "2-digit", minute: "2-digit" }) : "미정";
const ago = (iso: string | null | undefined) => {
  if (!iso) return "";
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "방금";
  if (m < 60) return `${m}분 전`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}시간 전`;
  return `${Math.floor(h / 24)}일 전`;
};

export default function SeedingClient({ stores, defaultStoreId }: { stores: StoreOpt[]; defaultStoreId: string | null }) {
  // 매장이 여러 개면(본사) 먼저 전체 매장 비교부터 보여준다.
  const [storeId, setStoreId] = useState(stores.length > 1 ? ALL : (defaultStoreId ?? stores[0]?.id ?? ""));
  const [overview, setOverview] = useState<SeedingOverviewRow[] | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [data, setData] = useState<SeedingData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("decide");
  // 루키·크리에이터 골라 보기 — 아래 모든 탭에 함께 적용된다.
  const [track, setTrack] = useState<"" | "rookie" | "creator">("");
  const [pending, start] = useTransition();

  const [tick, setTick] = useState(0);
  const reload = useCallback(async () => {
    setTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let alive = true;
    loadSeedingOverview(stores.map((s) => s.id)).then((r) => {
      if (alive && r.ok) setOverview(r.rows);
    });
    return () => {
      alive = false;
    };
  }, [stores, tick]);

  useEffect(() => {
    if (!storeId || storeId === ALL) return;
    let alive = true;
    loadSeeding(storeId).then((r) => {
      if (!alive) return;
      if (!r.ok) return setError(r.error);
      setError(null);
      setData(r.data);
    });
    return () => {
      alive = false;
    };
  }, [storeId, tick]);

  const everyone = data?.candidates ?? [];
  const c = track ? everyone.filter((x) => x.track === track) : everyone;
  const toDecide = c.filter((x) => x.status === "scheduled");
  const found = c.filter((x) => x.status === "found");
  const toConfirm = c.filter((x) => x.status === "dm_approved");
  const inProgress = c.filter((x) => ["dm_approved", "dm_sent", "negotiating", "agreed", "approved"].includes(x.status));
  const finished = c.filter((x) => ["done", "declined", "rejected", "no_reply", "failed"].includes(x.status));

  const tabs: { key: Tab; label: string; badge?: number }[] = [
    { key: "decide", label: "결정 대기", badge: toDecide.length },
    { key: "candidates", label: "후보", badge: found.length + toConfirm.filter((x) => !x.dm_confirmed_at).length },
    { key: "progress", label: "진행 중", badge: inProgress.length },
    { key: "all", label: "전체 목록" },
    { key: "plan", label: "일정 역산", badge: data?.targets.filter((t) => t.status === "active").length || undefined },
    { key: "settings", label: "조건 설정" },
  ];

  const pickStore = (id: string) => {
    setData(null);
    setError(null);
    setDetailId(null);
    setStoreId(id);
  };
  const storeSelect = stores.length > 1 && (
    <select value={storeId} onChange={(e) => pickStore(e.target.value)} className="h-10 rounded-xl border border-border bg-card px-3 text-sm">
      <option value={ALL}>전체 매장 비교</option>
      {stores.map((s) => (
        <option key={s.id} value={s.id}>
          {s.name}
        </option>
      ))}
    </select>
  );
  if (storeId === ALL) {
    return (
      <div className="flex flex-col gap-4">
        {storeSelect}
        {!overview ? <p className="text-sm text-muted">불러오는 중…</p> : <SeedingStoreCompare rows={overview} stores={stores} onPick={pickStore} />}
      </div>
    );
  }
  const myOverview = overview?.find((r) => r.storeId === storeId);
  const detail = detailId ? everyone.find((x) => x.id === detailId) : null;

  return (
    <OpenDetail.Provider value={setDetailId}>
    <div className="flex flex-col gap-4">
      {storeSelect}

      {data && !data.settings.enabled && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          이 매장의 시딩은 <b>꺼져</b> 있어요. 조건 설정에서 켜면 맥미니 작업기가 인플루언서를 찾기 시작합니다.
        </div>
      )}
      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>}
      {myOverview && tab !== "settings" && tab !== "plan" && <SeedingSummary row={myOverview} onTodo={setTab} />}

      {data && tab !== "settings" && tab !== "plan" && everyone.some((x) => x.track) && <TrackSwitch rows={everyone} value={track} onChange={setTrack} />}

      <div className="flex gap-1 overflow-x-auto rounded-xl bg-muted/30 p-1 text-xs">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`relative flex-1 whitespace-nowrap rounded-lg px-3 py-2 font-medium ${tab === t.key ? "bg-card text-foreground shadow-sm" : "text-muted"}`}
          >
            {t.label}
            {t.badge ? <span className="ml-1 rounded-full bg-brand px-1.5 text-[10px] text-white">{t.badge}</span> : null}
          </button>
        ))}
      </div>

      {!data ? (
        <p className="text-sm text-muted">불러오는 중…</p>
      ) : tab === "settings" ? (
        <SettingsForm key={`${storeId}:${data.settings.updated_at}`} storeId={storeId} initial={data.settings} onSaved={reload} />
      ) : tab === "plan" ? (
        <PlanTab storeId={storeId} data={data} onChanged={reload} pending={pending} start={start} />
      ) : tab === "decide" ? (
        <DecideList storeId={storeId} rows={toDecide} targets={data.targets} onChanged={reload} pending={pending} start={start} />
      ) : tab === "all" ? (
        <SeedingTable rows={c} onOpen={setDetailId} />
      ) : tab === "candidates" ? (
        <div className="flex flex-col gap-4">
          {toConfirm.length > 0 && data.settings.require_dm_approval && <ConfirmList storeId={storeId} rows={toConfirm} onChanged={reload} pending={pending} start={start} />}
          <FoundList storeId={storeId} rows={found} requireApproval={data.settings.require_dm_approval} onChanged={reload} pending={pending} start={start} />
        </div>
      ) : (
        <ProgressList storeId={storeId} rows={inProgress} finished={finished} targets={data.targets} settings={data.settings} onChanged={reload} pending={pending} start={start} />
      )}
      {detail && data && (
        <CandidateDetail storeId={storeId} c={detail} targets={data.targets} onClose={() => setDetailId(null)} onChanged={reload} />
      )}
    </div>
    </OpenDetail.Provider>
  );
}

// 루키·크리에이터 갈래 고르기 — 두 갈래의 진행 숫자를 나란히 보여 주고, 누르면 그 갈래만 본다.
function TrackSwitch({ rows, value, onChange }: { rows: SeedingCandidate[]; value: "" | "rookie" | "creator"; onChange: (v: "" | "rookie" | "creator") => void }) {
  const stat = (k: "rookie" | "creator") => {
    const r = rows.filter((x) => x.track === k);
    return {
      total: r.length,
      sent: r.filter((x) => x.dm_sent_at).length,
      replied: r.filter((x) => x.last_in_at).length,
      agreed: r.filter((x) => ["agreed", "scheduled", "approved", "done"].includes(x.status)).length,
    };
  };
  const card = (k: "rookie" | "creator", offer: string, on: string, off: string, dot: string) => {
    const s = stat(k);
    const active = value === k;
    return (
      <button type="button" onClick={() => onChange(active ? "" : k)} className={`flex-1 rounded-2xl border-2 p-3 text-left transition ${active ? on : off}`}>
        <div className="flex items-center gap-1.5">
          <span className={`h-2.5 w-2.5 rounded-full ${dot}`} />
          <span className="text-sm font-bold">{TRACK[k].label}</span>
          <span className="text-sm font-bold tabular-nums">{s.total}명</span>
          {active && <span className="ml-auto rounded-full bg-foreground px-2 py-0.5 text-[10px] font-semibold text-white">이것만 보는 중 ✕</span>}
        </div>
        <div className="mt-0.5 text-[10px] text-muted">{offer}</div>
        <div className="mt-2 grid grid-cols-3 gap-1 text-center text-[10px] text-muted">
          <div><div className="text-sm font-semibold tabular-nums text-foreground">{s.sent}</div>DM 보냄</div>
          <div><div className="text-sm font-semibold tabular-nums text-foreground">{s.replied}</div>답장{s.sent > 0 ? ` ${Math.round((s.replied / s.sent) * 100)}%` : ""}</div>
          <div><div className="text-sm font-semibold tabular-nums text-foreground">{s.agreed}</div>합의</div>
        </div>
      </button>
    );
  };
  return (
    <div className="flex gap-2">
      {card("creator", "검증된 조회수 · 식사권 + 현금 + 보너스", "border-violet-500 bg-violet-50", "border-violet-200 bg-card", "bg-violet-500")}
      {card("rookie", "가능성 · 식사권 + 조회수 보너스", "border-sky-400 bg-sky-50", "border-sky-200 bg-card", "bg-sky-400")}
    </div>
  );
}

function Badge({ status }: { status: SeedingCandidateStatus }) {
  return <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${TONE_CLASS[STATUS_TONE[status]]}`}>{STATUS_LABEL[status]}</span>;
}

function Flag({ country }: { country: string | null }) {
  const info = country ? COUNTRY[country.toUpperCase()] : null;
  return <span title={info?.name ?? country ?? ""}>{info?.flag ?? "🌐"}</span>;
}

function Terms({ t }: { t: SeedingTerms | null }) {
  if (!t) return <span className="text-muted">조건 없음</span>;
  return (
    <ul className="space-y-0.5 text-xs">
      {(t.fee_krw ?? 0) > 0 && <li>고정 보수 <b>{fmtKrw(t.fee_krw)}</b></li>}
      <li>식사권 <b>{fmtKrw(t.meal_krw)}</b></li>
      <li>공동 게시자 {t.collab ? "O" : "X"} · 2차 가공 {t.secondary_use ? `O (${t.secondary_use_months ?? "?"}개월 · ${t.secondary_use_scope ? SCOPE_LABEL[t.secondary_use_scope] : "범위 미정"})` : "X"}</li>
      <li>보너스: <b>{bonusLabel(t)}</b></li>
      {t.note && <li className="text-muted">{t.note}</li>}
    </ul>
  );
}

// 최근 영상 원자료(최대 10개)의 중앙값. 원자료가 6개 이상 있을 때만(예전 후보는 5개만 저장돼 있어 뺀다).
function medianViews(c: SeedingCandidate): number | null {
  const v = (c.recent_reels ?? []).map((r) => r.views).filter((x): x is number => typeof x === "number").sort((a, b) => a - b);
  if (v.length < 6) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : Math.round((v[m - 1] + v[m]) / 2);
}

function Head({ c, noDetail }: { c: SeedingCandidate; noDetail?: boolean }) {
  const open = useContext(OpenDetail);
  return (
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 text-sm font-semibold">
          <span className={`rounded px-1 py-0.5 text-[9px] font-bold ${PLATFORM[c.platform]?.color ?? ""}`}>{PLATFORM[c.platform]?.short ?? c.platform}</span>
          {c.track && <span title={TRACK[c.track].hint} className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${TRACK[c.track].color}`}>{TRACK[c.track].label}</span>}
          <Flag country={c.country} />
          <a href={PLATFORM[c.platform]?.profileUrl(c.ig_handle) ?? "#"} target="_blank" rel="noreferrer" className="truncate underline-offset-2 hover:underline">
            {c.platform === "xiaohongshu" ? c.display_name || c.ig_handle : `@${c.ig_handle}`}
          </a>
          {c.display_name && c.platform !== "xiaohongshu" && <span className="truncate text-xs font-normal text-muted">{c.display_name}</span>}
        </div>
        {c.resident_hint && <div className="mt-0.5"><span className="rounded bg-brand-light px-1.5 py-0.5 text-[10px] font-semibold text-brand-dark">{c.resident_hint.startsWith("지역") ? "📍" : "🇰🇷"} {c.resident_hint}</span></div>}
        <div className="mt-0.5 text-xs text-muted">
          팔로워 {fmtNum(c.followers)} · {c.platform === "xiaohongshu" ? "노트 평균" : "영상 평균"} {fmtNum(c.avg_reel_views)}회{medianViews(c) != null ? ` · 중앙값 ${fmtNum(medianViews(c))}회` : ""}{c.max_reel_views ? ` (최고 ${fmtNum(c.max_reel_views)})` : ""} · {LANG_NAME[c.language ?? ""] ?? c.language ?? "언어 ?"}
        </div>
        {c.linked_accounts && Object.keys(c.linked_accounts).length > 0 && (
          <div className="mt-0.5 flex flex-wrap gap-1 text-[10px] text-muted">
            연동:
            {Object.entries(c.linked_accounts).map(([k, v]) => (
              <span key={k} className="rounded bg-muted/40 px-1">{k === "youtube" ? "YouTube" : PLATFORM[k as keyof typeof PLATFORM]?.short ?? k} {v}</span>
            ))}
          </div>
        )}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <Badge status={c.status} />
        {!noDetail && (
          <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); open(c.id); }} className="rounded-full border border-border px-2 py-0.5 text-[10px] font-semibold text-foreground">
            상세 보기
          </button>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-muted/30 p-2">
      <div className="text-[10px] text-muted">{label}</div>
      <div className="text-sm font-semibold">{value}</div>
    </div>
  );
}
function H3({ children }: { children: React.ReactNode }) {
  return <h4 className="mb-1.5 mt-4 text-xs font-semibold text-muted">{children}</h4>;
}

// 한 사람 상세 — 프로필, 최근 영상별 조회수, 진행 이력, 조건, 대화 전체를 한 화면에.
// 대화에 직접 한마디 — 한국어로 쓰면 상대 언어로 옮겨 보여주고, 확인을 눌러야 작업기가 그 글 그대로 보낸다.
function ManagerMessage({ storeId, c, onChanged }: { storeId: string; c: SeedingCandidate; onChanged: () => Promise<void> }) {
  const [ko, setKo] = useState("");
  const [preview, setPreview] = useState<{ text: string; back_ko: string; from: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!["dm_sent", "negotiating", "agreed", "scheduled", "approved"].includes(c.status)) return null;
  if (c.manager_msg) {
    return (
      <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
        <div className="font-semibold">보내기 대기 중 · {ago(c.manager_msg_at)}</div>
        <div className="mt-1 whitespace-pre-wrap">{c.manager_msg}</div>
        {c.manager_msg_ko && c.manager_msg_ko !== c.manager_msg && <div className="mt-1 whitespace-pre-wrap border-t border-amber-200 pt-1 text-amber-800">{c.manager_msg_ko}</div>}
        <div className="mt-2 flex items-center justify-between">
          <span className="text-[10px]">작업기가 다음 발송 회차(10~21시 매시)에 이 글 그대로 보냅니다.</span>
          <button type="button" disabled={pending} className="font-semibold underline disabled:opacity-50" onClick={() => start(async () => { const r = await cancelManagerMessage(storeId, c.id); if (!r.ok) setErr(r.error); await onChanged(); })}>
            보내기 취소
          </button>
        </div>
        {err && <p className="mt-1 text-red-600">{err}</p>}
      </div>
    );
  }
  return (
    <div className="mt-3 rounded-xl border border-border p-3">
      <div className="text-xs font-semibold">직접 한마디 보내기</div>
      <p className="mt-0.5 text-[10px] text-muted">한국어로 쓰시면 상대 언어로 옮겨 보여 드려요. 확인을 눌러야 나가고, 그 뒤 대화는 AI가 이 글을 읽고 이어 갑니다.</p>
      <textarea value={ko} onChange={(e) => { setKo(e.target.value); setPreview(null); }} rows={3} maxLength={800} placeholder="예: 그 날짜는 예약이 꽉 차서 12일 저녁 7시는 어떠신가요?" className="mt-2 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
      {preview && preview.from === ko && (
        <div className="mt-2 rounded-xl bg-muted/30 p-2 text-xs">
          <div className="text-[10px] font-semibold text-muted">상대에게 나갈 글</div>
          <div className="mt-0.5 whitespace-pre-wrap leading-relaxed">{preview.text}</div>
          {preview.back_ko && preview.back_ko !== preview.text && (
            <>
              <div className="mt-2 text-[10px] font-semibold text-muted">위 글을 다시 한국어로 풀면 (뜻 확인용)</div>
              <div className="mt-0.5 whitespace-pre-wrap leading-relaxed text-muted">{preview.back_ko}</div>
            </>
          )}
        </div>
      )}
      {err && <p className="mt-1 text-[11px] text-red-600">{err}</p>}
      <div className="mt-2 flex justify-end gap-2">
        {preview && preview.from === ko ? (
          <>
            <button type="button" disabled={pending} onClick={() => start(async () => { setErr(null); const r = await previewManagerMessage(storeId, c.id, ko); if (r.ok) setPreview({ text: r.text, back_ko: r.back_ko, from: ko }); else setErr(r.error); })} className="h-9 rounded-xl border border-border px-3 text-xs font-semibold disabled:opacity-50">
              다시 번역
            </button>
            <button type="button" disabled={pending} onClick={() => start(async () => { setErr(null); const r = await queueManagerMessage(storeId, c.id, preview.text, ko); if (!r.ok) return setErr(r.error); setKo(""); setPreview(null); await onChanged(); })} className="h-9 rounded-xl bg-brand px-4 text-xs font-semibold text-white disabled:opacity-50">
              {pending ? "올리는 중…" : "이대로 보내기"}
            </button>
          </>
        ) : (
          <button type="button" disabled={pending || !ko.trim()} onClick={() => start(async () => { setErr(null); const r = await previewManagerMessage(storeId, c.id, ko); if (r.ok) setPreview({ text: r.text, back_ko: r.back_ko, from: ko }); else setErr(r.error); })} className="h-9 rounded-xl bg-foreground px-4 text-xs font-semibold text-white disabled:opacity-40">
            {pending ? "번역 중…" : "번역해서 미리보기"}
          </button>
        )}
      </div>
    </div>
  );
}

function CandidateDetail({ storeId, c, targets, onClose, onChanged }: { storeId: string; c: SeedingCandidate; targets: SeedingTarget[]; onClose: () => void; onChanged: () => Promise<void> }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);
  const reels = (c.recent_reels ?? []).filter((r) => r.url);
  const maxViews = Math.max(1, ...reels.map((r) => r.views ?? 0));
  const med = medianViews(c);
  const unit = c.platform === "xiaohongshu" ? "노트" : c.platform === "tiktok" ? "영상" : "릴스";
  const terms = c.agreed_terms ?? c.proposed_terms;
  const bonus = c.upload_views != null ? bonusFor(terms, c.upload_views) : 0;
  const target = c.target_id ? targets.find((t) => t.id === c.target_id) : null;
  const events = (
    [
      [c.found_at, "작업기가 찾음", c.score != null ? `점수 ${Math.round(c.score)}` : ""],
      [c.dm_draft_at, "첫 DM 초안 작성", ""],
      [c.dm_confirmed_at, "발송 전 확인(진행)", ""],
      [c.dm_sent_at, "첫 DM 보냄", c.sent_via === "burner" ? "협업 계정" : c.sent_via === "official" ? "공식 계정" : ""],
      [c.last_in_at, "상대의 마지막 답장", ""],
      [c.decided_at, c.manager_decision === "approve" ? "지점장 결정: 진행" : c.manager_decision === "decline" ? "지점장 결정: 보류" : "지점장 결정", c.manager_note ?? ""],
      [c.visit_at, c.visited_at ? "방문 예정이었던 날" : "방문 예정", c.visit_party ? `${c.visit_party}명` : ""],
      [c.visited_at, "방문 확인", ""],
      [c.followup_at, "업로드 독촉 DM", ""],
      [c.uploaded_at, "업로드 확인", c.upload_views != null ? `${fmtNum(c.upload_views)}회` : ""],
    ] as [string | null, string, string][]
  )
    .filter((e): e is [string, string, string] => !!e[0])
    .sort((a, b) => a[0].localeCompare(b[0]));
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 md:items-center md:p-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-card shadow-xl md:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-2 border-b border-border px-4 py-3">
          <div className="min-w-0 flex-1">
            <Head c={c} noDetail />
          </div>
          <button type="button" onClick={onClose} aria-label="닫기" className="h-8 w-8 shrink-0 rounded-full bg-muted/40 text-sm">✕</button>
        </div>
        {c.track && (
          <div className={`px-4 py-1.5 text-[11px] font-medium ${TRACK[c.track].color}`}>
            <b>{TRACK[c.track].label}</b> · {TRACK[c.track].hint}
          </div>
        )}
        <div className="overflow-y-auto px-4 pb-6 pt-3">
          <div className="grid grid-cols-3 gap-1.5 md:grid-cols-6">
            <Stat label="팔로워" value={fmtNum(c.followers)} />
            <Stat label={`${unit} 평균`} value={`${fmtNum(c.avg_reel_views)}회`} />
            <Stat label="중앙값" value={med != null ? `${fmtNum(med)}회` : "-"} />
            <Stat label="최고" value={c.max_reel_views ? `${fmtNum(c.max_reel_views)}회` : "-"} />
            <Stat label="팔로워 대비 평균" value={c.followers && c.avg_reel_views ? `${Math.round((c.avg_reel_views / c.followers) * 100)}%` : "-"} />
            <Stat label="나라 · 언어" value={`${COUNTRY[(c.country ?? "").toUpperCase()]?.name ?? c.country ?? "?"} · ${LANG_NAME[c.language ?? ""] ?? c.language ?? "?"}`} />
          </div>
          <a href={PLATFORM[c.platform]?.profileUrl(c.ig_handle) ?? "#"} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs font-semibold text-brand underline-offset-2 hover:underline">
            {PLATFORM[c.platform]?.label ?? c.platform} 프로필 열기 ↗
          </a>

          {c.bio && (
            <>
              <H3>소개글</H3>
              <p className="whitespace-pre-wrap rounded-xl bg-muted/30 px-3 py-2 text-xs leading-relaxed">{c.bio}</p>
            </>
          )}

          {reels.length > 0 && (
            <>
              <H3>최근 {unit} {reels.length}개 조회수</H3>
              <div className="flex flex-col gap-1">
                {reels.map((r, i) => (
                  <a key={i} href={r.url} target="_blank" rel="noreferrer" className="group grid grid-cols-[3.2rem_1fr_3.6rem] items-center gap-2 text-[11px]">
                    <span className="text-muted">{r.posted_at ? new Date(r.posted_at).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric" }) : `#${i + 1}`}</span>
                    <span className="min-w-0">
                      <span className="block h-2 rounded-full bg-black/5">
                        <span className="block h-2 rounded-full bg-brand" style={{ width: `${Math.max(2, Math.round(((r.views ?? 0) / maxViews) * 100))}%` }} />
                      </span>
                      {r.caption && <span className="mt-0.5 block truncate text-[10px] text-muted group-hover:text-foreground">{r.caption}</span>}
                    </span>
                    <span className="text-right font-semibold tabular-nums">{fmtNum(r.views)}회</span>
                  </a>
                ))}
              </div>
              <p className="mt-1 text-[10px] text-muted">막대를 누르면 그 게시물이 열려요. 찾았을 때 기준 숫자입니다.</p>
            </>
          )}

          <H3>진행 이력</H3>
          <ol className="flex flex-col gap-1.5 border-l-2 border-border pl-3">
            {events.map(([at, label, extra], i) => (
              <li key={i} className="text-xs">
                <span className="font-semibold">{label}</span>
                {extra && <span className="ml-1 text-muted">· {extra}</span>}
                <div className="text-[10px] text-muted">{fmtDate(at)}</div>
              </li>
            ))}
          </ol>
          {c.worker_note && <p className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">작업기 메모: {c.worker_note}</p>}

          <H3>{c.agreed_terms ? "합의한 조건" : "제안한 조건"}</H3>
          <div className="rounded-xl bg-muted/30 p-2"><Terms t={terms} /></div>
          {c.agreed_terms && c.proposed_terms && JSON.stringify(c.agreed_terms) !== JSON.stringify(c.proposed_terms) && (
            <details className="mt-1 text-xs">
              <summary className="cursor-pointer text-muted">처음 제안한 조건 보기</summary>
              <div className="mt-1 rounded-xl border border-dashed border-border p-2"><Terms t={c.proposed_terms} /></div>
            </details>
          )}
          {target && <p className="mt-2 text-xs text-muted">연결된 피크 목표: <b className="text-foreground">{target.name}</b> · 피크 {fmtYmd(target.peak_start)}</p>}
          <TargetFit c={c} targets={targets} />

          {c.uploaded_at && (
            <>
              <H3>업로드 성과</H3>
              <div className="rounded-xl bg-green-50 px-3 py-2 text-xs text-green-800">
                {fmtDate(c.uploaded_at)} 확인 · 조회수 {c.upload_views != null ? `${fmtNum(c.upload_views)}회` : "미입력"} · 보너스 {bonus > 0 ? fmtKrw(bonus) : "없음"}
                {c.upload_url && <a href={c.upload_url} target="_blank" rel="noreferrer" className="ml-2 underline">게시물 열기 ↗</a>}
              </div>
            </>
          )}

          {c.ai_summary && (
            <>
              <H3>AI 요약</H3>
              <p className="rounded-xl bg-purple-50 px-3 py-2 text-xs text-purple-900">{c.ai_summary}</p>
            </>
          )}

          {c.status === "dm_approved" && c.dm_draft && (
            <>
              <H3>보낼 첫 DM 초안</H3>
              <div className="whitespace-pre-wrap rounded-xl bg-muted/30 px-3 py-2 text-xs leading-relaxed">{c.dm_draft}</div>
              {c.dm_draft_ko && <div className="mt-1 whitespace-pre-wrap rounded-xl border border-dashed border-border px-3 py-2 text-xs leading-relaxed">{c.dm_draft_ko}</div>}
            </>
          )}

          <H3>대화 전체</H3>
          <Conversation key={c.last_message_at ?? "none"} storeId={storeId} candidateId={c.id} />
          <ManagerMessage storeId={storeId} c={c} onChanged={onChanged} />
        </div>
      </div>
    </div>
  );
}

function Conversation({ storeId, candidateId }: { storeId: string; candidateId: string }) {
  const [rows, setRows] = useState<SeedingMessage[] | null>(null);
  useEffect(() => {
    void loadMessages(storeId, candidateId).then((r) => setRows(r.ok ? r.rows : []));
  }, [storeId, candidateId]);
  if (!rows) return <p className="text-xs text-muted">대화 불러오는 중…</p>;
  if (rows.length === 0) return <p className="text-xs text-muted">아직 주고받은 메시지가 없어요.</p>;
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-[10px] text-muted">상대에게는 상대 언어 원문만 갑니다. 아래 한국어는 보기 편하게 앱에서만 붙인 번역이에요.</p>
      {rows.map((m) => (
        <div key={m.id} className={`max-w-[92%] rounded-xl px-3 py-2 text-xs ${m.direction === "out" ? "self-end bg-brand-light" : "self-start bg-muted/40"}`}>
          <div className="whitespace-pre-wrap">{m.text}</div>
          {m.translated_ko && m.translated_ko !== m.text && (
            <div className="mt-1 whitespace-pre-wrap border-t border-black/5 pt-1 text-[11px] text-muted">
              <span className="mr-1 rounded bg-black/5 px-1 text-[9px]">한국어 번역</span>
              {m.translated_ko}
            </div>
          )}
          <div className="mt-1 text-[10px] text-muted">
            {m.direction === "out" ? (m.source === "manager" ? "우리 (직접 씀)" : "우리") : "상대"} · {fmtDate(m.sent_at)}
          </div>
        </div>
      ))}
    </div>
  );
}

/** 후보의 방문 예정일이 목표(또는 가장 가까운 목표)의 방문 마감 안인지 */
function TargetFit({ c, targets }: { c: SeedingCandidate; targets: SeedingTarget[] }) {
  const t = (c.target_id && targets.find((x) => x.id === c.target_id)) || targets.filter((x) => x.status === "active").find((x) => !c.visit_at || x.peak_start >= ymd(new Date(c.visit_at)));
  if (!t || !c.visit_at) return null;
  const plan = planFor(t.peak_start, t);
  const visitYmd = ymd(new Date(c.visit_at));
  const slack = daysUntil(plan.visit_by, visitYmd); // 양수면 여유
  const ok = slack >= 0;
  return (
    <div className={`mt-2 rounded-xl px-3 py-2 text-xs ${ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}>
      <b>{t.name}</b> 기준 방문 마감 {fmtYmd(plan.visit_by)} · 업로드 마감 {fmtYmd(plan.upload_by)} → {ok ? `여유 ${slack}일` : `${-slack}일 늦음 — 피크 전 노출이 어려울 수 있어요`}
    </div>
  );
}

function DecideList({ storeId, rows, targets, onChanged, pending, start }: { storeId: string; rows: SeedingCandidate[]; targets: SeedingTarget[]; onChanged: () => Promise<void>; pending: boolean; start: (fn: () => Promise<void>) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [note, setNote] = useState("");
  if (rows.length === 0) return <p className="rounded-xl border border-border bg-card px-3 py-6 text-center text-sm text-muted">결정을 기다리는 제안이 없어요.<br />조건·일정이 잡힌 인플루언서가 생기면 푸시로 알려드려요.</p>;
  return (
    <div className="flex flex-col gap-3">
      {rows.map((c) => (
        <div key={c.id} className={`rounded-2xl border border-purple-200 bg-card p-3 ${trackBar(c)}`}>
          <Head c={c} />
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl bg-muted/30 p-2">
              <div className="text-[10px] text-muted">방문 예정</div>
              <div className="font-semibold">{fmtDate(c.visit_at)}</div>
              {c.visit_party && <div className="text-muted">{c.visit_party}명</div>}
            </div>
            <div className="rounded-xl bg-muted/30 p-2">
              <div className="text-[10px] text-muted">합의 조건</div>
              <Terms t={c.agreed_terms ?? c.proposed_terms} />
            </div>
          </div>
          {c.ai_summary && <p className="mt-2 rounded-xl bg-purple-50 px-3 py-2 text-xs text-purple-900">{c.ai_summary}</p>}
          <TargetFit c={c} targets={targets} />
          <button type="button" className="mt-2 text-xs text-brand underline-offset-2 hover:underline" onClick={() => setOpen(open === c.id ? null : c.id)}>
            {open === c.id ? "대화 닫기" : "대화 보기"}
          </button>
          {open === c.id && (
            <div className="mt-2">
              <Conversation storeId={storeId} candidateId={c.id} />
            </div>
          )}
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="메모(선택) — 예: 룸 배정, 시그니처 메뉴 안내" className="mt-3 h-9 w-full rounded-xl border border-border bg-background px-3 text-xs" />
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={() => start(async () => { await decideCandidate(storeId, c.id, "decline", note); setNote(""); await onChanged(); })}
              className="h-11 rounded-xl border border-border bg-background text-sm font-semibold text-foreground disabled:opacity-50"
            >
              보류
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => start(async () => { await decideCandidate(storeId, c.id, "approve", note); setNote(""); await onChanged(); })}
              className="h-11 rounded-xl bg-brand text-sm font-semibold text-white disabled:opacity-50"
            >
              진행
            </button>
          </div>
          <p className="mt-1.5 text-[10px] text-muted">진행을 누르면 작업기가 상대에게 확정 안내 DM을, 보류를 누르면 정중한 거절 DM을 보냅니다.</p>
        </div>
      ))}
    </div>
  );
}

// 발송 전 확인 — DM 승인한 후보의 첫 DM 초안을 보여주고, '진행'을 눌러야 작업기가 그 글 그대로 보낸다.
function ConfirmList({ storeId, rows, onChanged, pending, start }: { storeId: string; rows: SeedingCandidate[]; onChanged: () => Promise<void>; pending: boolean; start: (fn: () => Promise<void>) => void }) {
  const [asked, setAsked] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<Record<string, string>>({});
  const next = rows.find((r) => !r.dm_draft && !asked.includes(r.id))?.id ?? null;
  // 초안이 없는 후보는 한 번에 하나씩 차례로 만든다(끝나면 다음 사람).
  useEffect(() => {
    if (!next || busy) return;
    (async () => {
      setAsked((a) => [...a, next]);
      setBusy(next);
      const r = await prepareDmDraft(storeId, next);
      if (!r.ok) setErr((e) => ({ ...e, [next]: r.error }));
      await onChanged();
      setBusy(null);
    })();
  }, [next, busy, storeId, onChanged]);
  const rewrite = (id: string) => start(async () => { setBusy(id); setErr((e) => ({ ...e, [id]: "" })); const r = await prepareDmDraft(storeId, id, true); if (!r.ok) setErr((e) => ({ ...e, [id]: r.error })); setBusy(null); await onChanged(); });
  const waiting = rows.filter((r) => r.dm_draft && !r.dm_confirmed_at);
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">발송 전 확인 <span className="text-xs font-normal text-muted">{rows.length}명</span></h3>
        {waiting.length > 1 && (
          <button type="button" disabled={pending} onClick={() => start(async () => { await confirmDm(storeId, waiting.map((r) => r.id)); await onChanged(); })} className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40">
            전부 진행 ({waiting.length})
          </button>
        )}
      </div>
      <p className="text-[11px] text-muted">아래 글이 그대로 나갑니다. 상대에게는 원문만 가고, 한국어는 확인용 번역이에요. <b>진행</b>을 눌러야 작업기가 보냅니다.</p>
      {rows.map((c) => (
        <div key={c.id} className={`rounded-2xl border bg-card p-3 ${c.dm_confirmed_at ? "border-green-300" : "border-brand"} ${trackBar(c)}`}>
          <Head c={c} />
          {!c.dm_draft ? (
            <p className="mt-2 rounded-xl bg-muted/30 px-3 py-3 text-xs text-muted">{err[c.id] ? err[c.id] : busy === c.id ? "초안 만드는 중…" : "초안 대기 중…"}{err[c.id] && <button type="button" className="ml-2 text-brand underline" onClick={() => rewrite(c.id)}>다시 쓰기</button>}</p>
          ) : (
            <>
              <div className="mt-2 whitespace-pre-wrap rounded-xl bg-muted/30 px-3 py-2 text-xs leading-relaxed">{c.dm_draft}</div>
              {c.dm_draft_ko && (
                <div className="mt-1.5 rounded-xl border border-dashed border-border px-3 py-2">
                  <div className="text-[10px] font-semibold text-muted">한국어 번역 (확인용)</div>
                  <div className="mt-0.5 whitespace-pre-wrap text-xs leading-relaxed">{c.dm_draft_ko}</div>
                </div>
              )}
              {err[c.id] && <p className="mt-1 text-[11px] text-red-600">{err[c.id]}</p>}
              {c.dm_confirmed_at ? (
                <div className="mt-2 flex items-center justify-between rounded-xl bg-green-50 px-3 py-2 text-xs text-green-800">
                  <span>진행 확인됨 · 작업기가 다음 실행 때 보냅니다</span>
                  <button type="button" disabled={pending} className="underline" onClick={() => start(async () => { await cancelDm(storeId, c.id, "hold"); await onChanged(); })}>발송 멈춤</button>
                </div>
              ) : (
                <div className="mt-2 grid grid-cols-3 gap-2">
                  <button type="button" disabled={pending} onClick={() => start(async () => { await cancelDm(storeId, c.id, "back"); await onChanged(); })} className="h-10 rounded-xl border border-border text-xs font-semibold disabled:opacity-40">취소</button>
                  <button type="button" disabled={pending || busy === c.id} onClick={() => rewrite(c.id)} className="h-10 rounded-xl border border-border text-xs font-semibold disabled:opacity-40">{busy === c.id ? "쓰는 중…" : "다시 쓰기"}</button>
                  <button type="button" disabled={pending} onClick={() => start(async () => { await confirmDm(storeId, [c.id]); await onChanged(); })} className="h-10 rounded-xl bg-brand text-xs font-semibold text-white disabled:opacity-40">진행</button>
                </div>
              )}
            </>
          )}
        </div>
      ))}
    </section>
  );
}

function FoundList({ storeId, rows, requireApproval, onChanged, pending, start }: { storeId: string; rows: SeedingCandidate[]; requireApproval: boolean; onChanged: () => Promise<void>; pending: boolean; start: (fn: () => Promise<void>) => void }) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const sorted = useMemo(() => [...rows].sort((a, b) => (b.score ?? 0) - (a.score ?? 0)), [rows]);
  if (rows.length === 0) return <p className="rounded-xl border border-border bg-card px-3 py-6 text-center text-sm text-muted">새로 찾은 후보가 없어요.<br />{requireApproval ? "작업기가 조건에 맞는 인플루언서를 찾으면 여기에 쌓이고 푸시로 알려드려요." : "DM 승인이 꺼져 있어 찾는 즉시 발송 대기로 넘어갑니다."}</p>;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-xs text-muted">
        <span>{rows.length}명 · 점수 높은 순</span>
        <button type="button" className="text-brand" onClick={() => setSel(sel.size === rows.length ? new Set() : new Set(rows.map((r) => r.id)))}>
          {sel.size === rows.length ? "선택 해제" : "전체 선택"}
        </button>
      </div>
      {sorted.map((c) => (
        <label key={c.id} className={`flex gap-3 rounded-2xl border bg-card p-3 ${sel.has(c.id) ? "border-brand" : "border-border"} ${trackBar(c)}`}>
          <input type="checkbox" checked={sel.has(c.id)} onChange={() => toggle(c.id)} className="mt-1 h-4 w-4" />
          <div className="min-w-0 flex-1">
            <Head c={c} />
            {c.bio && <p className="mt-1 line-clamp-2 text-xs text-muted">{c.bio}</p>}
            {c.recent_reels && c.recent_reels.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1">
                {c.recent_reels.slice(0, 10).map((r, i) => (
                  <a key={i} href={r.url} target="_blank" rel="noreferrer" className="rounded-md bg-muted/40 px-1.5 py-0.5 text-[10px] text-muted hover:text-foreground">
                    {c.platform === "xiaohongshu" ? "노트" : c.platform === "tiktok" ? "영상" : "릴스"} {fmtNum(r.views)}회
                  </a>
                ))}
              </div>
            )}
            {c.score != null && <div className="mt-1 text-[10px] text-muted">점수 {Math.round(c.score)} · 발견 {ago(c.found_at)}</div>}
          </div>
        </label>
      ))}
      <div className="sticky bottom-24 grid grid-cols-2 gap-2 rounded-2xl border border-border bg-card/95 p-2 backdrop-blur">
        <button type="button" disabled={pending || sel.size === 0} onClick={() => start(async () => { await reviewCandidates(storeId, [...sel], "reject"); setSel(new Set()); await onChanged(); })} className="h-11 rounded-xl border border-border text-sm font-semibold disabled:opacity-40">
          제외 {sel.size ? `(${sel.size})` : ""}
        </button>
        <button type="button" disabled={pending || sel.size === 0} onClick={() => start(async () => { await reviewCandidates(storeId, [...sel], "approve_dm"); setSel(new Set()); await onChanged(); })} className="h-11 rounded-xl bg-brand text-sm font-semibold text-white disabled:opacity-40">
          DM 보내기 승인 {sel.size ? `(${sel.size})` : ""}
        </button>
      </div>
    </div>
  );
}

function ProgressList({ storeId, rows, finished, targets, settings, onChanged, pending, start }: { storeId: string; rows: SeedingCandidate[]; finished: SeedingCandidate[]; targets: SeedingTarget[]; settings: SettingsInput; onChanged: () => Promise<void>; pending: boolean; start: (fn: () => Promise<void>) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [showFinished, setShowFinished] = useState(false);
  const list = showFinished ? finished : rows;
  const today = todayYmd();
  const activeTargets = targets.filter((t) => t.status === "active");
  const uploadState = (c: SeedingCandidate) => {
    if (c.status !== "approved") return null;
    const base = c.visited_at ?? c.visit_at;
    if (!base) return null;
    const since = daysUntil(today, ymd(new Date(base))); // 방문 후 며칠
    if (since < 0) return null;
    const lead: number = (c.target_id ? targets.find((t) => t.id === c.target_id)?.upload_lead_days : undefined) ?? settings.upload_lead_days;
    return since > lead + 3 ? { tone: "bg-red-50 text-red-700", text: `방문 후 ${since}일 · 업로드 지연(평균 ${lead}일)` } : { tone: "bg-amber-50 text-amber-700", text: `방문 후 ${since}일 · 업로드 대기(평균 ${lead}일)` };
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2 text-xs">
        <button type="button" onClick={() => setShowFinished(false)} className={`rounded-full px-3 py-1 ${!showFinished ? "bg-foreground text-white" : "bg-muted/40 text-muted"}`}>진행 중 {rows.length}</button>
        <button type="button" onClick={() => setShowFinished(true)} className={`rounded-full px-3 py-1 ${showFinished ? "bg-foreground text-white" : "bg-muted/40 text-muted"}`}>끝난 건 {finished.length}</button>
      </div>
      {list.length === 0 && <p className="rounded-xl border border-border bg-card px-3 py-6 text-center text-sm text-muted">{showFinished ? "끝난 건이 없어요." : "진행 중인 대화가 없어요."}</p>}
      {list.map((c) => (
        <div key={c.id} className={`rounded-2xl border border-border bg-card p-3 ${trackBar(c)}`}>
          <Head c={c} />
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            {c.dm_sent_at && <span>DM {ago(c.dm_sent_at)}</span>}
            {c.last_in_at && <span>상대 답 {ago(c.last_in_at)}</span>}
            {c.visit_at && <span>방문 {fmtDate(c.visit_at)}</span>}
            {c.worker_note && <span className="text-red-600">{c.worker_note}</span>}
          </div>
          {c.ai_summary && <p className="mt-2 text-xs">{c.ai_summary}</p>}
          {(c.agreed_terms || c.status === "approved") && <div className="mt-2 rounded-xl bg-muted/30 p-2"><Terms t={c.agreed_terms ?? c.proposed_terms} /></div>}
          {(() => { const u = uploadState(c); return u ? <div className={`mt-2 rounded-xl px-3 py-1.5 text-xs ${u.tone}`}>{u.text}{c.followup_at ? ` · 독촉 DM ${ago(c.followup_at)}` : ""}</div> : null; })()}
          {c.uploaded_at && (
            <div className="mt-2 rounded-xl bg-green-50 px-3 py-1.5 text-xs text-green-800">
              업로드 확인 {fmtDate(c.uploaded_at)}{c.visited_at ? ` · 방문 후 ${Math.max(0, Math.round((new Date(c.uploaded_at).getTime() - new Date(c.visited_at).getTime()) / 86_400_000))}일` : ""}
              {c.upload_url && <a href={c.upload_url} target="_blank" rel="noreferrer" className="ml-2 underline">게시물</a>}
              {c.upload_views != null && ` · ${fmtNum(c.upload_views)}회`}
              {c.upload_views != null && bonusFor(c.agreed_terms ?? c.proposed_terms, c.upload_views) > 0 && ` · 보너스 ${fmtKrw(bonusFor(c.agreed_terms ?? c.proposed_terms, c.upload_views))}`}
            </div>
          )}
          {activeTargets.length > 0 && !showFinished && (
            <select value={c.target_id ?? ""} onChange={(e) => start(async () => { await assignTarget(storeId, c.id, e.target.value || null); await onChanged(); })} className="mt-2 h-8 w-full rounded-lg border border-border bg-background px-2 text-xs">
              <option value="">피크 목표 연결 안 함</option>
              {activeTargets.map((t) => <option key={t.id} value={t.id}>{t.name} · 피크 {fmtYmd(t.peak_start)}</option>)}
            </select>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button type="button" className="text-xs text-brand underline-offset-2 hover:underline" onClick={() => setOpen(open === c.id ? null : c.id)}>
              {open === c.id ? "대화 닫기" : "대화 보기"}
            </button>
            {c.status === "approved" && !c.visited_at && (
              <button type="button" disabled={pending} onClick={() => start(async () => { await markVisited(storeId, c.id); await onChanged(); })} className="ml-auto h-8 rounded-lg bg-green-600 px-3 text-xs font-semibold text-white disabled:opacity-50">
                방문 확인
              </button>
            )}
            {c.status === "approved" && !c.visited_at && (
              <button type="button" disabled={pending} onClick={() => start(async () => { if (confirm("노쇼로 종료할까요?")) { await markNoShow(storeId, c.id); await onChanged(); } })} className="h-8 rounded-lg border border-border px-3 text-xs font-semibold disabled:opacity-50">
                노쇼
              </button>
            )}
            {c.status === "approved" && !c.uploaded_at && (
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  const url = prompt("게시물 링크를 붙여넣어 주세요") ?? "";
                  if (!url.trim()) return;
                  const v = prompt("지금 조회수(선택, 숫자만)") ?? "";
                  start(async () => { await markUploaded(storeId, c.id, url, Number(v.replace(/[^\d]/g, "")) || null); await onChanged(); });
                }}
                className={`h-8 rounded-lg bg-brand px-3 text-xs font-semibold text-white disabled:opacity-50 ${c.visited_at ? "ml-auto" : ""}`}
              >
                업로드 확인
              </button>
            )}
            {["negotiating", "agreed"].includes(c.status) && (
              <button type="button" disabled={pending} onClick={() => start(async () => { await decideCandidate(storeId, c.id, "decline"); await onChanged(); })} className="ml-auto h-8 rounded-lg border border-border px-3 text-xs font-semibold disabled:opacity-50">
                대화 중단
              </button>
            )}
          </div>
          {open === c.id && (
            <div className="mt-2">
              <Conversation storeId={storeId} candidateId={c.id} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

const COUNTRY_CHOICES = COUNTRY_CHOICE_KEYS.map((c) => [c, COUNTRY[c]] as const);

function PlanRow({ label, date, today }: { label: string; date: string; today: string }) {
  const u = urgency(date, today);
  const d = daysUntil(date, today);
  return (
    <div className="flex items-center justify-between text-xs">
      <span className="text-muted">{label}</span>
      <span className="flex items-center gap-1.5">
        <b>{fmtYmd(date)}</b>
        <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${URG_CLASS[u]}`}>{u === "past" ? `${-d}일 지남` : d === 0 ? "오늘" : `D-${d}`}</span>
      </span>
    </div>
  );
}

function PlanCard({ title, sub, plan, today, children }: { title: React.ReactNode; sub?: React.ReactNode; plan: Plan; today: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-sm font-semibold">{title}</div>
          {sub && <div className="text-xs text-muted">{sub}</div>}
        </div>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${URG_CLASS[urgency(plan.dm_start_by, today)]}`}>시딩 시작 {URG_LABEL[urgency(plan.dm_start_by, today)]}</span>
      </div>
      <div className="mt-2 flex flex-col gap-1 rounded-xl bg-muted/30 p-2">
        <PlanRow label="① 시딩 시작(첫 DM)" date={plan.dm_start_by} today={today} />
        <PlanRow label="② 비딩·일정 확정" date={plan.bidding_done_by} today={today} />
        <PlanRow label="③ 방문 마감" date={plan.visit_by} today={today} />
        <PlanRow label="④ 업로드 마감" date={plan.upload_by} today={today} />
        <PlanRow label="⑤ 피크(손님 몰림)" date={plan.peak} today={today} />
      </div>
      {children}
    </div>
  );
}

function PlanTab({ storeId, data, onChanged, pending, start }: { storeId: string; data: SeedingData; onChanged: () => Promise<void>; pending: boolean; start: (fn: () => Promise<void>) => void }) {
  const today = todayYmd();
  const s = data.settings;
  const active = data.targets.filter((t) => t.status === "active");
  const taken = new Set(active.map((t) => t.holiday_key).filter(Boolean));
  const holidays = upcomingHolidays(s.countries.length ? s.countries : [...TARGET_COUNTRIES], today, 180).filter((h) => !taken.has(h.key));
  const [name, setName] = useState("");
  const [peak, setPeak] = useState("");
  const [cty, setCty] = useState<string[]>([]);
  const countByTarget = (id: string) => data.candidates.filter((c) => c.target_id === id);
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-2xl border border-border bg-card p-3 text-xs">
        <div className="font-semibold">역산 기준</div>
        <p className="mt-1 text-muted">
          피크 <b>{s.buffer_days}일 전</b>까지 업로드 → 그 <b>{s.upload_lead_days}일 전</b>까지 방문(방문→업로드 평균) → 방문 2일 전 비딩 완료 → 그 <b>{s.negotiation_days}일 전</b> 첫 DM. 기준은 조건 설정에서 바꿉니다.
        </p>
        {data.leadStats.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {data.leadStats.map((l: LeadStat) => (
              <span key={l.country} className="rounded-full bg-muted/40 px-2 py-0.5">
                {COUNTRY[l.country]?.flag ?? ""} {COUNTRY[l.country]?.name ?? l.country} 실제 평균 <b>{l.avg_days}일</b> ({l.n}건)
              </span>
            ))}
          </div>
        ) : (
          <p className="mt-1 text-[10px] text-muted">업로드 확인이 쌓이면 나라별 실제 &ldquo;방문→업로드&rdquo; 평균이 여기에 표시돼 9일 가정을 대신합니다.</p>
        )}
      </div>

      {active.length > 0 && (
        <section>
          <h3 className="mb-2 text-sm font-semibold">잡아둔 피크 목표</h3>
          <div className="flex flex-col gap-2">
            {active.map((t) => {
              const plan = planFor(t.peak_start, t);
              const cs = countByTarget(t.id);
              const n = (st: SeedingCandidateStatus[]) => cs.filter((c) => st.includes(c.status)).length;
              return (
                <PlanCard key={t.id} title={t.name} sub={`${t.countries.map((c) => COUNTRY[c]?.flag ?? c).join(" ")} 피크 ${fmtYmd(t.peak_start)}${t.peak_end ? `~${fmtYmd(t.peak_end)}` : ""}`} plan={plan} today={today}>
                  <div className="mt-2 grid grid-cols-4 gap-1 text-center text-[11px]">
                    <div className="rounded-lg bg-muted/30 py-1"><div className="font-semibold">{n(["dm_sent", "negotiating", "agreed", "scheduled"])}</div><div className="text-muted">대화 중</div></div>
                    <div className="rounded-lg bg-muted/30 py-1"><div className="font-semibold">{n(["approved"])}</div><div className="text-muted">방문 확정</div></div>
                    <div className="rounded-lg bg-muted/30 py-1"><div className="font-semibold">{cs.filter((c) => c.visited_at && !c.uploaded_at).length}</div><div className="text-muted">업로드 대기</div></div>
                    <div className="rounded-lg bg-muted/30 py-1"><div className="font-semibold">{cs.filter((c) => c.uploaded_at).length}</div><div className="text-muted">업로드 완료</div></div>
                  </div>
                  <div className="mt-2 flex justify-end gap-2">
                    <button type="button" disabled={pending} onClick={() => start(async () => { await setTargetStatus(storeId, t.id, "cancelled"); await onChanged(); })} className="h-8 rounded-lg border border-border px-3 text-xs disabled:opacity-50">취소</button>
                    <button type="button" disabled={pending} onClick={() => start(async () => { await setTargetStatus(storeId, t.id, "done"); await onChanged(); })} className="h-8 rounded-lg bg-foreground px-3 text-xs font-semibold text-white disabled:opacity-50">끝남</button>
                  </div>
                </PlanCard>
              );
            })}
          </div>
        </section>
      )}

      <section>
        <h3 className="mb-2 text-sm font-semibold">다가오는 명절·연휴 (6개월)</h3>
        {holidays.length === 0 && <p className="text-xs text-muted">선택한 나라의 다가오는 연휴가 없어요.</p>}
        <div className="flex flex-col gap-2">
          {holidays.map((h) => {
            const plan = planFor(h.start, s);
            return (
              <PlanCard key={h.key} title={<span>{COUNTRY[h.country]?.flag} {COUNTRY[h.country]?.name} {h.name}</span>} sub={`${fmtYmd(h.start)}~${fmtYmd(h.end)}${h.note ? ` · ${h.note}` : ""}`} plan={plan} today={today}>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => start(async () => { await createTarget(storeId, { name: `${COUNTRY[h.country]?.name ?? h.country} ${h.name}`, countries: [h.country], peak_start: h.start, peak_end: h.end, source: "holiday", holiday_key: h.key }); await onChanged(); })}
                  className="mt-2 h-9 w-full rounded-xl bg-brand text-xs font-semibold text-white disabled:opacity-50"
                >
                  이 피크를 목표로 잡기
                </button>
              </PlanCard>
            );
          })}
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-3">
        <h3 className="mb-2 text-sm font-semibold">직접 피크 추가</h3>
        <div className="grid grid-cols-2 gap-2">
          <Field label="이름"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 연말 12/31" className={inputCls} /></Field>
          <Field label="피크 시작일"><input type="date" value={peak} onChange={(e) => setPeak(e.target.value)} className={inputCls} /></Field>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {COUNTRY_CHOICES.map(([code, info]) => (
            <button key={code} type="button" onClick={() => setCty((v) => (v.includes(code) ? v.filter((x) => x !== code) : [...v, code]))} className={`rounded-full border px-2.5 py-1 text-xs ${cty.includes(code) ? "border-brand bg-brand-light text-brand-dark" : "border-border text-muted"}`}>
              {info.flag} {info.name}
            </button>
          ))}
        </div>
        {peak && <div className="mt-2 text-[11px] text-muted">미리보기: 첫 DM {fmtYmd(planFor(peak, s).dm_start_by)} → 방문 마감 {fmtYmd(planFor(peak, s).visit_by)} → 업로드 마감 {fmtYmd(planFor(peak, s).upload_by)}</div>}
        <button type="button" disabled={pending || !peak || !name.trim()} onClick={() => start(async () => { await createTarget(storeId, { name, countries: cty, peak_start: peak, source: "manual" }); setName(""); setPeak(""); setCty([]); await onChanged(); })} className="mt-2 h-10 w-full rounded-xl bg-foreground text-xs font-semibold text-white disabled:opacity-40">
          목표 추가
        </button>
      </section>
    </div>
  );
}
const inputCls = "h-10 rounded-xl border border-border bg-background px-3 text-sm";

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="flex flex-col gap-1 text-xs">
      <span className="font-medium text-foreground">{label}</span>
      {children}
      {hint && <span className="text-[10px] text-muted">{hint}</span>}
    </label>
  );
}

function SettingsForm({ storeId, initial, onSaved }: { storeId: string; initial: SettingsInput & { updated_at: string }; onSaved: () => Promise<void> }) {
  const [f, setF] = useState<SettingsInput>({ ...initial });
  const [hashtags, setHashtags] = useState(initial.search_hashtags.join(", "));
  const [locations, setLocations] = useState(initial.search_locations.join(", "));
  const [localKw, setLocalKw] = useState((initial.local_keywords ?? []).join(", "));
  const [ttTags, setTtTags] = useState(initial.tiktok_hashtags.join(", "));
  const [xhsKw, setXhsKw] = useState(initial.xhs_keywords.join(", "));
  const togglePlatform = (p: (typeof PLATFORM_KEYS)[number]) => setF((s) => ({ ...s, platforms: s.platforms.includes(p) ? s.platforms.filter((x) => x !== p) : [...s.platforms, p] }));
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const num = (k: keyof SettingsInput) => (e: React.ChangeEvent<HTMLInputElement>) => setF((s) => ({ ...s, [k]: Number(e.target.value.replace(/[^\d]/g, "")) || 0 }));
  const toggleCountry = (code: string) => setF((s) => ({ ...s, countries: s.countries.includes(code) ? s.countries.filter((c) => c !== code) : [...s.countries, code] }));
  const save = () =>
    start(async () => {
      const r = await saveSeedingSettings(storeId, {
        ...f,
        search_hashtags: hashtags.split(/[,\s]+/).filter(Boolean),
        search_locations: locations.split(",").map((s) => s.trim()).filter(Boolean),
        local_keywords: localKw.split(/[,\s]+/).filter(Boolean),
        tiktok_hashtags: ttTags.split(/[,\s]+/).filter(Boolean),
        xhs_keywords: xhsKw.split(",").map((s) => s.trim()).filter(Boolean),
      });
      setMsg(r.ok ? "저장했어요." : r.error);
      if (r.ok) await onSaved();
    });
  return (
    <div className="flex flex-col gap-4">
      <label className="flex items-center justify-between rounded-2xl border border-border bg-card px-3 py-3">
        <span className="text-sm font-semibold">시딩 자동화 켜기</span>
        <input type="checkbox" checked={f.enabled} onChange={(e) => setF((s) => ({ ...s, enabled: e.target.checked }))} className="h-5 w-5" />
      </label>

      <section className="rounded-2xl border border-border bg-card p-3">
        <h3 className="mb-2 text-sm font-semibold">어디서 찾을까</h3>
        <div className="flex flex-wrap gap-1.5">
          {PLATFORM_KEYS.map((p) => (
            <button key={p} type="button" onClick={() => togglePlatform(p)} className={`rounded-full border px-3 py-1.5 text-xs font-medium ${f.platforms.includes(p) ? "border-brand bg-brand-light text-brand-dark" : "border-border text-muted"}`}>
              {PLATFORM[p].label}
            </button>
          ))}
        </div>
        <p className="mt-1 text-[10px] text-muted">샤오홍슈는 중국어로, 틱톡·인스타는 상대 국가 언어로 DM을 보내요. 인플루언서 소개글에 적힌 다른 플랫폼 계정(연동 계정)도 같이 모아 보여줍니다.</p>
      </section>

      <section className="rounded-2xl border border-border bg-card p-3">
        <h3 className="mb-2 text-sm font-semibold">누구를 찾을까</h3>
        <p className="mb-2 text-[10px] text-muted">두 갈래로 찾아요. <b className="text-violet-700">크리에이터</b>는 조회수가 검증된 사람(식사권 + 현금 고정 보수 + 조회수 보너스), <b className="text-sky-700">루키</b>는 가능성을 보는 사람(식사권 + 조회수 보너스만)이에요. 크리에이터 기준을 넘으면 크리에이터, 아니면 루키 기준으로 봅니다.</p>
        <div className="mb-1 text-[11px] font-semibold text-sky-700">루키</div>
        <div className="mb-3 grid grid-cols-2 gap-2">
          <Field label="팔로워 최소"><input inputMode="numeric" value={(f.rookie_min_followers ?? 0).toLocaleString("ko-KR")} onChange={num("rookie_min_followers")} className={inputCls} /></Field>
          <Field label="팔로워 최대" hint="0이면 상한 없음"><input inputMode="numeric" value={(f.rookie_max_followers ?? 0).toLocaleString("ko-KR")} onChange={num("rookie_max_followers")} className={inputCls} /></Field>
          <Field label="릴스 평균 조회수 최소" hint="0이면 루키는 찾지 않아요"><input inputMode="numeric" value={(f.rookie_min_views ?? 0).toLocaleString("ko-KR")} onChange={num("rookie_min_views")} className={inputCls} /></Field>
        </div>
        <div className="mb-1 text-[11px] font-semibold text-violet-700">크리에이터</div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="팔로워 최소"><input inputMode="numeric" value={f.min_followers.toLocaleString("ko-KR")} onChange={num("min_followers")} className={inputCls} /></Field>
          <Field label="팔로워 최대" hint="0이면 상한 없음. 식사권만으로 오는 건 보통 1만 이하"><input inputMode="numeric" value={(f.max_followers ?? 0).toLocaleString("ko-KR")} onChange={num("max_followers")} className={inputCls} /></Field>
          <Field label="릴스 평균 조회수 최소" hint="최근 영상 10개(고정 영상 제외)의 평균"><input inputMode="numeric" value={f.min_reel_views.toLocaleString("ko-KR")} onChange={num("min_reel_views")} className={inputCls} /></Field>
          <Field label="릴스 중앙값 조회수 최소" hint="최근 영상 10개의 중앙값. 평균과 둘 다 넘어야 후보로 받아요(0이면 보지 않음)"><input inputMode="numeric" value={(f.min_median_views ?? 0).toLocaleString("ko-KR")} onChange={num("min_median_views")} className={inputCls} /></Field>
        </div>
        <label className="mt-2 flex items-start gap-2 text-xs"><input type="checkbox" className="mt-0.5" checked={!!f.prefer_kr_residents} onChange={(e) => setF((s) => ({ ...s, prefer_kr_residents: e.target.checked }))} /><span>한국에 사는 외국인(교환학생·유학생·거주자) 우선<span className="block text-[10px] text-muted">소개글에 “유학·교환학생·한국 거주” 같은 말이 있으면 표시하고 위로 올려요. 소개글에 안 적은 사람은 못 알아봅니다.</span></span></label>
        <div className="mt-2 text-xs font-medium">국가 (DM 언어는 국가에 맞춰 자동)</div>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {COUNTRY_CHOICES.map(([code, info]) => (
            <button key={code} type="button" onClick={() => toggleCountry(code)} className={`rounded-full border px-2.5 py-1 text-xs ${f.countries.includes(code) ? "border-brand bg-brand-light text-brand-dark" : "border-border text-muted"}`}>
              {info.flag} {info.name}
            </button>
          ))}
        </div>
        <div className="mt-2 grid gap-2">
          <Field label="지역 키워드 (국내 지역 계정만 찾을 때)" hint="쉼표로 구분. 예: 하남, 미사, 강동, 구리, 다산. 소개글·게시글에 이 단어가 있는 계정만 후보로 올려요. 비워두면 지역 조건 없이 찾습니다(해외 대상 매장). 쓰려면 위 국가에서 한국을 켜세요."><input value={localKw} onChange={(e) => setLocalKw(e.target.value)} className={inputCls} /></Field>
          {f.platforms.includes("instagram") && <Field label="인스타 검색 해시태그" hint="쉼표로 구분. 예: seoulfood, 성수맛집, koreatravel"><input value={hashtags} onChange={(e) => setHashtags(e.target.value)} className={inputCls} /></Field>}
          {f.platforms.includes("instagram") && <Field label="인스타 위치 태그" hint="인스타 위치 이름. 예: Seongsu-dong, 성수동"><input value={locations} onChange={(e) => setLocations(e.target.value)} className={inputCls} /></Field>}
          {f.platforms.includes("tiktok") && <Field label="틱톡 검색 해시태그" hint="예: seoulfood, koreatrip, 서울맛집"><input value={ttTags} onChange={(e) => setTtTags(e.target.value)} className={inputCls} /></Field>}
          {f.platforms.includes("xiaohongshu") && <Field label="샤오홍슈 검색어" hint="중국어 키워드, 쉼표로 구분. 예: 首尔美食, 首尔旅行, 圣水洞"><input value={xhsKw} onChange={(e) => setXhsKw(e.target.value)} className={inputCls} /></Field>}
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-3">
        <h3 className="mb-2 text-sm font-semibold">무엇을 제안할까</h3>
        <div className="grid grid-cols-2 gap-2">
          <Field label="식사권 지원 (원)"><input inputMode="numeric" value={f.offer_meal_krw.toLocaleString("ko-KR")} onChange={num("offer_meal_krw")} className={inputCls} /></Field>
          <Field label="식사권 비딩 상한 (원)" hint="AI가 협상해도 이 금액은 넘기지 않아요"><input inputMode="numeric" value={f.max_meal_krw.toLocaleString("ko-KR")} onChange={num("max_meal_krw")} className={inputCls} /></Field>
          <Field label="보너스 기준 조회수"><input inputMode="numeric" value={f.bonus_views.toLocaleString("ko-KR")} onChange={num("bonus_views")} className={inputCls} /></Field>
          <Field label="보너스 금액 (원)"><input inputMode="numeric" value={f.bonus_krw.toLocaleString("ko-KR")} onChange={num("bonus_krw")} className={inputCls} /></Field>
          <Field label="추가 구간 (조회수마다)" hint="0이면 구간 없음. 예: 100,000"><input inputMode="numeric" value={(f.bonus_step_views ?? 0).toLocaleString("ko-KR")} onChange={num("bonus_step_views")} className={inputCls} /></Field>
          <Field label="구간당 추가 금액 (원)" hint="예: 50,000"><input inputMode="numeric" value={(f.bonus_step_krw ?? 0).toLocaleString("ko-KR")} onChange={num("bonus_step_krw")} className={inputCls} /></Field>
          <Field label="보너스 총액 상한 (원)" hint="0이면 상한 없음 — 영상이 크게 터지면 그만큼 나갑니다"><input inputMode="numeric" value={(f.bonus_total_cap_krw ?? 0).toLocaleString("ko-KR")} onChange={num("bonus_total_cap_krw")} className={inputCls} /></Field>
          <Field label="보너스 비딩 상한 (원)"><input inputMode="numeric" value={f.max_bonus_krw.toLocaleString("ko-KR")} onChange={num("max_bonus_krw")} className={inputCls} /></Field>
          <Field label="고정 보수 1구간 — 중앙값 조회수 이상" hint="최근 영상 10개의 중앙값 기준"><input inputMode="numeric" value={(f.fee_tier1_views ?? 0).toLocaleString("ko-KR")} onChange={num("fee_tier1_views")} className={inputCls} /></Field>
          <Field label="1구간 고정 보수 (원)" hint="0이면 없음. AI는 이 금액을 올리지 않고 설득해요"><input inputMode="numeric" value={(f.fee_tier1_krw ?? 0).toLocaleString("ko-KR")} onChange={num("fee_tier1_krw")} className={inputCls} /></Field>
          <Field label="고정 보수 2구간 — 중앙값 조회수 이상"><input inputMode="numeric" value={(f.fee_tier2_views ?? 0).toLocaleString("ko-KR")} onChange={num("fee_tier2_views")} className={inputCls} /></Field>
          <Field label="2구간 고정 보수 (원)" hint="0이면 없음"><input inputMode="numeric" value={(f.fee_tier2_krw ?? 0).toLocaleString("ko-KR")} onChange={num("fee_tier2_krw")} className={inputCls} /></Field>
        </div>
        <div className="mt-2 flex flex-col gap-1.5 text-xs">
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.offer_collab} onChange={(e) => setF((s) => ({ ...s, offer_collab: e.target.checked }))} /> 릴스 공동 게시자(collab) 태그 요청</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.offer_secondary_use} onChange={(e) => setF((s) => ({ ...s, offer_secondary_use: e.target.checked }))} /> 2차 가공(인플루언서 콘텐츠를 우리가 재사용) 허용 요청</label>
        </div>
        {f.offer_secondary_use && (
          <div className="mt-2 grid grid-cols-2 gap-2 rounded-xl bg-muted/30 p-2">
            <label className="col-span-2 flex items-start gap-2 text-xs"><input type="checkbox" className="mt-0.5" checked={!!f.secondary_optional} onChange={(e) => setF((s) => ({ ...s, secondary_optional: e.target.checked }))} /><span>2차 가공은 선택 사항으로 (허락한 사람에게만 조회수 보너스)<span className="block text-[10px] text-muted">기본 제안은 식사권 + 릴스 1편만. 2차 가공을 허락하면 보너스를 받는다고 따로 안내해요. 허락하지 않으면 보너스 없이 진행합니다.</span></span></label>
            <Field label="2차 가공 기간 (개월)"><input inputMode="numeric" value={String(f.secondary_use_months)} onChange={num("secondary_use_months")} className={inputCls} /></Field>
            <Field label="범위">
              <select value={f.secondary_use_scope} onChange={(e) => setF((s) => ({ ...s, secondary_use_scope: e.target.value as "sns" | "ads" }))} className={inputCls}>
                <option value="ads">{SCOPE_LABEL.ads}</option>
                <option value="sns">{SCOPE_LABEL.sns}</option>
              </select>
            </Field>
            <label className="col-span-2 flex items-center gap-2 text-xs"><input type="checkbox" checked={f.secondary_use_credit} onChange={(e) => setF((s) => ({ ...s, secondary_use_credit: e.target.checked }))} /> 재사용할 때 원작자 아이디 표기</label>
            <p className="col-span-2 text-[10px] text-muted">상대가 광고 사용을 거부하면 AI가 &ldquo;SNS 재게시만&rdquo;으로 물러나고, 그것도 거부하면 2차 가공 없이 진행합니다.</p>
          </div>
        )}
        <div className="mt-2">
          <Field label="매장 소개 (AI가 DM에 참고)" hint="메뉴·분위기·위치·영업시간·라스트오더. 여기 없는 내용은 AI가 지어내지 않아요.">
            <textarea value={f.brief ?? ""} onChange={(e) => setF((s) => ({ ...s, brief: e.target.value }))} rows={4} className="rounded-xl border border-border bg-background px-3 py-2 text-sm" />
          </Field>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-3">
        <h3 className="mb-2 text-sm font-semibold">일정 역산 기준</h3>
        <div className="grid grid-cols-3 gap-2">
          <Field label="피크 며칠 전 업로드"><input inputMode="numeric" value={String(f.buffer_days)} onChange={num("buffer_days")} className={inputCls} /></Field>
          <Field label="방문→업로드 (일)"><input inputMode="numeric" value={String(f.upload_lead_days)} onChange={num("upload_lead_days")} className={inputCls} /></Field>
          <Field label="첫 DM→일정 확정 (일)"><input inputMode="numeric" value={String(f.negotiation_days)} onChange={num("negotiation_days")} className={inputCls} /></Field>
        </div>
        <p className="mt-1 text-[10px] text-muted">예: 12/31 피크, 6일 전 업로드(12/25), 9일 전 방문(12/16), 2일 전 비딩 완료(12/14), 10일 전 첫 DM(12/4).</p>
      </section>

      <section className="rounded-2xl border border-border bg-card p-3">
        <h3 className="mb-2 text-sm font-semibold">안전장치</h3>
        <div className="grid grid-cols-2 gap-2">
          <Field label="하루 DM 상한" hint="새 계정은 10 이하 권장"><input inputMode="numeric" value={String(f.daily_dm_cap)} onChange={num("daily_dm_cap")} className={inputCls} /></Field>
          <Field label="인스타 DM 계정">
            <select value={f.sender_account} onChange={(e) => setF((s) => ({ ...s, sender_account: e.target.value as "official" | "burner" }))} className={inputCls}>
              <option value="official">매장 공식 계정</option>
              <option value="burner">브랜드 협업 계정 (여러 매장 공용)</option>
            </select>
          </Field>
          {f.platforms.includes("tiktok") && (
            <Field label="틱톡 DM 계정">
              <select value={f.tiktok_sender} onChange={(e) => setF((s) => ({ ...s, tiktok_sender: e.target.value as "official" | "burner" }))} className={inputCls}>
                <option value="official">매장 공식 계정</option>
                <option value="burner">가계정</option>
              </select>
            </Field>
          )}
          {f.platforms.includes("xiaohongshu") && (
            <Field label="샤오홍슈 쪽지 계정">
              <select value={f.xhs_sender} onChange={(e) => setF((s) => ({ ...s, xhs_sender: e.target.value as "official" | "burner" }))} className={inputCls}>
                <option value="official">매장 공식 계정</option>
                <option value="burner">가계정</option>
              </select>
            </Field>
          )}
        </div>
        <label className="mt-2 flex items-center gap-2 text-xs"><input type="checkbox" checked={f.require_dm_approval} onChange={(e) => setF((s) => ({ ...s, require_dm_approval: e.target.checked }))} /> DM 보내기 전에 지점장이 후보를 승인</label>
        <p className="mt-1 text-[10px] text-muted">끄면 찾는 즉시 발송 대기로 넘어가요. 공식 계정으로 보낼 땐 켜 두는 걸 권장합니다.</p>
      </section>

      {msg && <p className="text-xs text-muted">{msg}</p>}
      <button type="button" disabled={pending} onClick={save} className="h-12 rounded-xl bg-brand text-sm font-semibold text-white disabled:opacity-50">
        {pending ? "저장 중…" : "저장"}
      </button>
    </div>
  );
}
