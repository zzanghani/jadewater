"use server";

import { createClient } from "@/lib/supabase/server";
import { bonusFor, defaultTerms, draftSeedingMessage, foreignFragments, langForCountry, translateManagerMessage, PLATFORM } from "@/lib/seeding";
import { kstDateString } from "@/lib/date";
import type { SeedingCandidate, SeedingMessage, SeedingSettings, SeedingTarget } from "@/lib/types";

type Supa = Awaited<ReturnType<typeof createClient>>;

// 지점장(자기 매장)·본사 마스터만.
async function authStore(storeId: string): Promise<{ error: string } | { supabase: Supa; userId: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "로그인이 필요합니다." };
  const { data: p } = await supabase.from("profiles").select("role, store_id, department, status").eq("id", user.id).maybeSingle();
  if (!p || p.status !== "approved" || p.department || p.role !== "owner" || (p.store_id && p.store_id !== storeId)) {
    return { error: "이 매장의 인플루언서 시딩을 볼 권한이 없어요." };
  }
  return { supabase, userId: user.id };
}

/** 나라별 실제 방문→업로드 소요일 통계(데이터가 쌓이면 9일 가정을 대체) */
export type LeadStat = { country: string; n: number; avg_days: number };
export type SeedingData = { settings: SeedingSettings; candidates: SeedingCandidate[]; targets: SeedingTarget[]; leadStats: LeadStat[] };

export async function loadSeeding(storeId: string): Promise<{ ok: true; data: SeedingData } | { ok: false; error: string }> {
  const auth = await authStore(storeId);
  if ("error" in auth) return { ok: false, error: auth.error };
  const { supabase } = auth;
  const [{ data: settings }, { data: candidates, error }, { data: targets }, { data: uploaded }] = await Promise.all([
    supabase.from("seeding_settings").select("*").eq("store_id", storeId).maybeSingle(),
    supabase.from("seeding_candidates").select("*").eq("store_id", storeId).order("updated_at", { ascending: false }).limit(300),
    supabase.from("seeding_targets").select("*").eq("store_id", storeId).neq("status", "cancelled").order("peak_start"),
    // 소요일 통계는 전 매장 데이터를 쓴다(나라별 평균이라 매장 구분이 무의미). RLS로 본인 권한 범위만.
    supabase.from("seeding_candidates").select("country, visited_at, uploaded_at").not("uploaded_at", "is", null).not("visited_at", "is", null).limit(2000),
  ]);
  if (error) return { ok: false, error: error.message };
  const agg = new Map<string, { n: number; sum: number }>();
  for (const r of uploaded ?? []) {
    const days = (new Date(r.uploaded_at!).getTime() - new Date(r.visited_at!).getTime()) / 86_400_000;
    if (!(days >= 0 && days < 90)) continue;
    const key = r.country ?? "??";
    const a = agg.get(key) ?? { n: 0, sum: 0 };
    a.n++;
    a.sum += days;
    agg.set(key, a);
  }
  const leadStats: LeadStat[] = [...agg.entries()].map(([country, a]) => ({ country, n: a.n, avg_days: Math.round((a.sum / a.n) * 10) / 10 })).sort((a, b) => b.n - a.n);
  const s: SeedingSettings =
    settings ??
    ({
      store_id: storeId,
      enabled: false,
      min_followers: 5000,
      max_followers: 0,
      prefer_kr_residents: false,
      min_reel_views: 50000,
      min_median_views: 30000,
      rookie_min_followers: 3000,
      rookie_max_followers: 20000,
      rookie_min_views: 20000,
      countries: ["JP", "TW", "TH", "CN"],
      local_keywords: [],
      search_hashtags: [],
      search_locations: [],
      offer_meal_krw: 100000,
      max_meal_krw: 150000,
      offer_collab: true,
      offer_secondary_use: true,
      secondary_optional: false,
      bonus_views: 100000,
      bonus_krw: 100000,
      max_bonus_krw: 200000,
      bonus_step_views: 0,
      bonus_step_krw: 0,
      bonus_total_cap_krw: 0,
      fee_tier1_views: 15000,
      fee_tier1_krw: 100000,
      fee_tier2_views: 50000,
      fee_tier2_krw: 200000,
      daily_dm_cap: 10,
      require_dm_approval: true,
      sender_account: "official",
      brief: null,
      platforms: ["instagram"],
      tiktok_hashtags: [],
      xhs_keywords: [],
      tiktok_sender: "official",
      xhs_sender: "official",
      secondary_use_months: 6,
      secondary_use_scope: "ads",
      secondary_use_credit: true,
      buffer_days: 6,
      upload_lead_days: 9,
      negotiation_days: 10,
      updated_by: null,
      updated_at: new Date(0).toISOString(),
    } satisfies SeedingSettings);
  return { ok: true, data: { settings: s, candidates: candidates ?? [], targets: targets ?? [], leadStats } };
}

export type SettingsInput = Omit<SeedingSettings, "store_id" | "updated_by" | "updated_at">;

export async function saveSeedingSettings(storeId: string, input: SettingsInput): Promise<{ ok: true } | { ok: false; error: string }> {
  const auth = await authStore(storeId);
  if ("error" in auth) return { ok: false, error: auth.error };
  const n = (v: unknown, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number(v) || 0)));
  const list = (v: unknown) => (Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean).slice(0, 20) : []);
  const row = {
    store_id: storeId,
    enabled: !!input.enabled,
    min_followers: n(input.min_followers, 0, 100_000_000),
    max_followers: n(input.max_followers, 0, 100_000_000),
    prefer_kr_residents: !!input.prefer_kr_residents,
    min_reel_views: n(input.min_reel_views, 0, 1_000_000_000),
    min_median_views: n(input.min_median_views ?? 0, 0, 1_000_000_000),
    rookie_min_followers: n(input.rookie_min_followers ?? 0, 0, 100_000_000),
    rookie_max_followers: n(input.rookie_max_followers ?? 0, 0, 100_000_000),
    rookie_min_views: n(input.rookie_min_views ?? 0, 0, 1_000_000_000),
    countries: list(input.countries).map((c) => c.toUpperCase()).slice(0, 10),
    local_keywords: list(input.local_keywords).map((k) => k.replace(/^#/, "").slice(0, 20)),
    search_hashtags: list(input.search_hashtags).map((h) => h.replace(/^#/, "")),
    search_locations: list(input.search_locations),
    offer_meal_krw: n(input.offer_meal_krw, 0, 10_000_000),
    max_meal_krw: Math.max(n(input.max_meal_krw, 0, 10_000_000), n(input.offer_meal_krw, 0, 10_000_000)),
    offer_collab: !!input.offer_collab,
    offer_secondary_use: !!input.offer_secondary_use,
    secondary_optional: !!input.secondary_optional && !!input.offer_secondary_use,
    bonus_views: n(input.bonus_views, 0, 1_000_000_000),
    bonus_krw: n(input.bonus_krw, 0, 10_000_000),
    max_bonus_krw: Math.max(n(input.max_bonus_krw, 0, 10_000_000), n(input.bonus_krw, 0, 10_000_000)),
    bonus_step_views: n(input.bonus_step_views, 0, 1_000_000_000),
    bonus_step_krw: n(input.bonus_step_krw, 0, 10_000_000),
    bonus_total_cap_krw: n(input.bonus_total_cap_krw, 0, 1_000_000_000),
    fee_tier1_views: n(input.fee_tier1_views, 0, 1_000_000_000),
    fee_tier1_krw: n(input.fee_tier1_krw, 0, 10_000_000),
    fee_tier2_views: n(input.fee_tier2_views, 0, 1_000_000_000),
    fee_tier2_krw: n(input.fee_tier2_krw, 0, 10_000_000),
    daily_dm_cap: n(input.daily_dm_cap, 0, 100),
    require_dm_approval: !!input.require_dm_approval,
    sender_account: input.sender_account === "burner" ? ("burner" as const) : ("official" as const),
    brief: typeof input.brief === "string" && input.brief.trim() ? input.brief.trim().slice(0, 2000) : null,
    platforms: list(input.platforms).filter((p): p is "instagram" | "tiktok" | "xiaohongshu" => p === "instagram" || p === "tiktok" || p === "xiaohongshu"),
    tiktok_hashtags: list(input.tiktok_hashtags).map((h) => h.replace(/^#/, "")),
    xhs_keywords: list(input.xhs_keywords),
    tiktok_sender: input.tiktok_sender === "burner" ? ("burner" as const) : ("official" as const),
    xhs_sender: input.xhs_sender === "burner" ? ("burner" as const) : ("official" as const),
    secondary_use_months: n(input.secondary_use_months, 1, 60),
    secondary_use_scope: input.secondary_use_scope === "sns" ? ("sns" as const) : ("ads" as const),
    secondary_use_credit: !!input.secondary_use_credit,
    buffer_days: n(input.buffer_days, 0, 60),
    upload_lead_days: n(input.upload_lead_days, 0, 60),
    negotiation_days: n(input.negotiation_days, 0, 60),
    updated_by: auth.userId,
    updated_at: new Date().toISOString(),
  };
  const { error } = await auth.supabase.from("seeding_settings").upsert(row, { onConflict: "store_id" });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/** DM 보내기 승인(found → dm_approved) 또는 제외(→ rejected). */
export async function reviewCandidates(storeId: string, ids: string[], decision: "approve_dm" | "reject"): Promise<{ ok: true } | { ok: false; error: string }> {
  const auth = await authStore(storeId);
  if ("error" in auth) return { ok: false, error: auth.error };
  if (ids.length === 0) return { ok: true };
  const { data: settings } = await auth.supabase.from("seeding_settings").select("*").eq("store_id", storeId).maybeSingle();
  const patch =
    decision === "approve_dm"
      ? { status: "dm_approved" as const, proposed_terms: settings ? defaultTerms(settings) : null, dm_draft: null, dm_draft_ko: null, dm_draft_at: null, dm_confirmed_at: null, dm_confirmed_by: null, updated_at: new Date().toISOString() }
      : { status: "rejected" as const, dm_confirmed_at: null, updated_at: new Date().toISOString() };
  const { error } = await auth.supabase.from("seeding_candidates").update(patch).eq("store_id", storeId).in("id", ids).in("status", ["found", "dm_approved"]);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/** 일정 제안(scheduled)에 대한 지점장 결정 — 진행(approved) / 보류(declined). 작업기가 상대에게 안내 DM을 보낸다. */
export async function decideCandidate(storeId: string, id: string, decision: "approve" | "decline", note?: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const auth = await authStore(storeId);
  if ("error" in auth) return { ok: false, error: auth.error };
  const now = new Date().toISOString();
  const { error } = await auth.supabase
    .from("seeding_candidates")
    .update({
      status: decision === "approve" ? "approved" : "declined",
      manager_decision: decision,
      decided_by: auth.userId,
      decided_at: now,
      manager_note: note?.trim() || null,
      updated_at: now,
    })
    .eq("store_id", storeId)
    .eq("id", id)
    .in("status", ["scheduled", "agreed", "negotiating"]);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/** 방문 완료 표시 — 상태는 approved 그대로 두고(업로드 추적 계속) visited_at 만 찍는다. */
export async function markVisited(storeId: string, id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const auth = await authStore(storeId);
  if ("error" in auth) return { ok: false, error: auth.error };
  const now = new Date().toISOString();
  const { error } = await auth.supabase.from("seeding_candidates").update({ visited_at: now, updated_at: now }).eq("store_id", storeId).eq("id", id).eq("status", "approved");
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/** 업로드 확인 — 링크·조회수를 적고 완료(done). 방문 확인이 없으면 방문 예정일을 방문일로 본다. */
export async function markUploaded(storeId: string, id: string, url: string, views?: number | null): Promise<{ ok: true } | { ok: false; error: string }> {
  const auth = await authStore(storeId);
  if ("error" in auth) return { ok: false, error: auth.error };
  const { data: c } = await auth.supabase.from("seeding_candidates").select("visited_at, visit_at").eq("id", id).maybeSingle();
  const now = new Date().toISOString();
  const { error } = await auth.supabase
    .from("seeding_candidates")
    .update({
      status: "done",
      uploaded_at: now,
      upload_url: url.trim() || null,
      upload_views: views ?? null,
      visited_at: c?.visited_at ?? c?.visit_at ?? now,
      updated_at: now,
    })
    .eq("store_id", storeId)
    .eq("id", id)
    .in("status", ["approved", "done"]);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/** 노쇼 — 방문 안 함으로 종료 */
export async function markNoShow(storeId: string, id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const auth = await authStore(storeId);
  if ("error" in auth) return { ok: false, error: auth.error };
  const now = new Date().toISOString();
  const { error } = await auth.supabase.from("seeding_candidates").update({ status: "failed", worker_note: "노쇼", updated_at: now }).eq("store_id", storeId).eq("id", id).eq("status", "approved");
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export type TargetInput = { name: string; countries: string[]; peak_start: string; peak_end?: string | null; source?: "holiday" | "manual"; holiday_key?: string | null; note?: string | null };

/** 피크 목표 만들기 — 그때 설정의 역산 기준을 복사해 둔다. */
export async function createTarget(storeId: string, input: TargetInput): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const auth = await authStore(storeId);
  if ("error" in auth) return { ok: false, error: auth.error };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.peak_start)) return { ok: false, error: "피크 날짜 형식이 올바르지 않아요." };
  const { data: s } = await auth.supabase.from("seeding_settings").select("buffer_days, upload_lead_days, negotiation_days").eq("store_id", storeId).maybeSingle();
  const { data, error } = await auth.supabase
    .from("seeding_targets")
    .insert({
      store_id: storeId,
      name: input.name.trim().slice(0, 60) || "피크",
      countries: (input.countries ?? []).map((c) => c.toUpperCase()).slice(0, 10),
      peak_start: input.peak_start,
      peak_end: input.peak_end && /^\d{4}-\d{2}-\d{2}$/.test(input.peak_end) ? input.peak_end : null,
      source: input.source === "holiday" ? "holiday" : "manual",
      holiday_key: input.holiday_key ?? null,
      buffer_days: s?.buffer_days ?? 6,
      upload_lead_days: s?.upload_lead_days ?? 9,
      negotiation_days: s?.negotiation_days ?? 10,
      note: input.note?.trim() || null,
      created_by: auth.userId,
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, id: data.id };
}

export async function setTargetStatus(storeId: string, id: string, status: "active" | "done" | "cancelled"): Promise<{ ok: true } | { ok: false; error: string }> {
  const auth = await authStore(storeId);
  if ("error" in auth) return { ok: false, error: auth.error };
  const { error } = await auth.supabase.from("seeding_targets").update({ status }).eq("store_id", storeId).eq("id", id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/** 후보를 피크 목표에 연결(또는 해제) */
export async function assignTarget(storeId: string, candidateId: string, targetId: string | null): Promise<{ ok: true } | { ok: false; error: string }> {
  const auth = await authStore(storeId);
  if ("error" in auth) return { ok: false, error: auth.error };
  const { error } = await auth.supabase.from("seeding_candidates").update({ target_id: targetId, updated_at: new Date().toISOString() }).eq("store_id", storeId).eq("id", candidateId);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function loadMessages(storeId: string, candidateId: string): Promise<{ ok: true; rows: SeedingMessage[] } | { ok: false; error: string }> {
  const auth = await authStore(storeId);
  if ("error" in auth) return { ok: false, error: auth.error };
  const { data, error } = await auth.supabase.from("seeding_messages").select("*").eq("candidate_id", candidateId).order("sent_at");
  if (error) return { ok: false, error: error.message };
  return { ok: true, rows: data ?? [] };
}

/** 발송 전 확인용 첫 DM 초안을 만들어 저장한다(이미 있으면 그대로, force면 다시 쓴다). 다시 쓰면 '진행' 확인은 풀린다. */
export async function prepareDmDraft(storeId: string, candidateId: string, force = false): Promise<{ ok: true } | { ok: false; error: string }> {
  const auth = await authStore(storeId);
  if ("error" in auth) return { ok: false, error: auth.error };
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return { ok: false, error: "AI 키가 설정되지 않았어요." };
  const [{ data: c }, { data: s }, { data: store }] = await Promise.all([
    auth.supabase.from("seeding_candidates").select("*").eq("id", candidateId).eq("store_id", storeId).maybeSingle(),
    auth.supabase.from("seeding_settings").select("*").eq("store_id", storeId).maybeSingle(),
    auth.supabase.from("stores").select("name").eq("id", storeId).maybeSingle(),
  ]);
  if (!c || !s) return { ok: false, error: "후보 또는 설정을 찾지 못했어요." };
  if (c.status !== "dm_approved") return { ok: false, error: "발송 대기 상태가 아니에요." };
  if (c.dm_draft && !force) return { ok: true };
  const d = await draftSeedingMessage({ storeName: store?.name ?? "매장", settings: s as SeedingSettings, candidate: c as SeedingCandidate, history: [], purpose: "first_dm", todayKst: kstDateString(0) }, apiKey);
  if (!d) return { ok: false, error: "초안을 만들지 못했어요. 잠시 뒤 '다시 쓰기'를 눌러 주세요." };
  const now = new Date().toISOString();
  const { error } = await auth.supabase.from("seeding_candidates").update({ dm_draft: d.reply, dm_draft_ko: d.reply_ko || null, dm_draft_at: now, dm_confirmed_at: null, dm_confirmed_by: null, updated_at: now }).eq("id", candidateId).eq("status", "dm_approved");
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/** 초안을 확인하고 '진행' — 이때부터 작업기가 그 글 그대로 보낸다. */
export async function confirmDm(storeId: string, ids: string[]): Promise<{ ok: true } | { ok: false; error: string }> {
  const auth = await authStore(storeId);
  if ("error" in auth) return { ok: false, error: auth.error };
  if (ids.length === 0) return { ok: true };
  const now = new Date().toISOString();
  const { error } = await auth.supabase.from("seeding_candidates").update({ dm_confirmed_at: now, dm_confirmed_by: auth.userId, updated_at: now }).eq("store_id", storeId).in("id", ids).eq("status", "dm_approved").not("dm_draft", "is", null);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/** 발송 취소 — '진행'만 풀거나(hold), 후보 목록으로 되돌린다(back). 이미 보낸 건 되돌릴 수 없다. */
export async function cancelDm(storeId: string, id: string, mode: "hold" | "back"): Promise<{ ok: true } | { ok: false; error: string }> {
  const auth = await authStore(storeId);
  if ("error" in auth) return { ok: false, error: auth.error };
  const now = new Date().toISOString();
  const patch = mode === "hold" ? { dm_confirmed_at: null, dm_confirmed_by: null, updated_at: now } : { status: "found" as const, dm_draft: null, dm_draft_ko: null, dm_draft_at: null, dm_confirmed_at: null, dm_confirmed_by: null, updated_at: now };
  const { error } = await auth.supabase.from("seeding_candidates").update(patch).eq("store_id", storeId).eq("id", id).eq("status", "dm_approved");
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/** 매장별 시딩 현황 요약 — 단계별 인원, 지금 할 일, 지원 금액, 조회수. 본인 권한 범위의 매장만. */
export type SeedingOverviewRow = {
  storeId: string;
  enabled: boolean;
  found: number; // 찾은 사람 전체
  dmSent: number; // DM 보낸 사람
  replied: number; // 답장 온 사람
  agreed: number; // 조건 합의(일정 제안·진행 확정·완료 포함)
  visited: number; // 방문
  uploaded: number; // 업로드
  todoDecide: number; // 결정 대기
  todoConfirm: number; // 발송 전 확인
  todoReview: number; // 새 후보 검토
  inTalk: number; // 대화 중
  uploadWaiting: number; // 방문했는데 업로드 전
  spentKrw: number; // 업로드된 건의 지원 금액(식사권+고정 보수+조회수 보너스)
  plannedKrw: number; // 진행 확정·업로드 전인 건의 예정 금액(식사권+고정 보수)
  views: number; // 업로드 게시물 조회수 합
  lastActivity: string | null;
};

export async function loadSeedingOverview(storeIds: string[]): Promise<{ ok: true; rows: SeedingOverviewRow[] } | { ok: false; error: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "로그인이 필요합니다." };
  const { data: p } = await supabase.from("profiles").select("role, store_id, department, status").eq("id", user.id).maybeSingle();
  if (!p || p.status !== "approved" || p.department || p.role !== "owner") return { ok: false, error: "인플루언서 시딩을 볼 권한이 없어요." };
  const ids = (p.store_id ? storeIds.filter((s) => s === p.store_id) : storeIds).slice(0, 30);
  if (ids.length === 0) return { ok: true, rows: [] };

  type Lite = Pick<SeedingCandidate, "store_id" | "status" | "dm_sent_at" | "dm_confirmed_at" | "last_in_at" | "visited_at" | "uploaded_at" | "upload_views" | "agreed_terms" | "proposed_terms" | "updated_at">;
  const all: Lite[] = [];
  for (let from = 0; from < 20000; from += 1000) {
    const { data, error } = await supabase
      .from("seeding_candidates")
      .select("store_id, status, dm_sent_at, dm_confirmed_at, last_in_at, visited_at, uploaded_at, upload_views, agreed_terms, proposed_terms, updated_at")
      .in("store_id", ids)
      .order("id")
      .range(from, from + 999);
    if (error) return { ok: false, error: error.message };
    all.push(...((data ?? []) as Lite[]));
    if (!data || data.length < 1000) break;
  }
  const { data: settings } = await supabase.from("seeding_settings").select("store_id, enabled").in("store_id", ids);
  const enabledBy = new Map((settings ?? []).map((s) => [s.store_id, !!s.enabled]));

  const blank = (storeId: string): SeedingOverviewRow => ({ storeId, enabled: enabledBy.get(storeId) ?? false, found: 0, dmSent: 0, replied: 0, agreed: 0, visited: 0, uploaded: 0, todoDecide: 0, todoConfirm: 0, todoReview: 0, inTalk: 0, uploadWaiting: 0, spentKrw: 0, plannedKrw: 0, views: 0, lastActivity: null });
  const by = new Map(ids.map((id) => [id, blank(id)]));
  for (const c of all) {
    const r = by.get(c.store_id);
    if (!r) continue;
    const t = c.agreed_terms ?? c.proposed_terms;
    const base = (t?.meal_krw ?? 0) + (t?.fee_krw ?? 0);
    r.found++;
    if (c.dm_sent_at) r.dmSent++;
    if (c.last_in_at) r.replied++;
    if (["agreed", "scheduled", "approved", "done"].includes(c.status)) r.agreed++;
    if (c.visited_at) r.visited++;
    if (c.uploaded_at) {
      r.uploaded++;
      r.views += c.upload_views ?? 0;
      r.spentKrw += base + bonusFor(t, c.upload_views);
    } else if (c.status === "approved") {
      r.plannedKrw += base;
      if (c.visited_at) r.uploadWaiting++;
    }
    if (c.status === "scheduled") r.todoDecide++;
    if (c.status === "dm_approved" && !c.dm_confirmed_at) r.todoConfirm++;
    if (c.status === "found") r.todoReview++;
    if (["dm_sent", "negotiating", "agreed"].includes(c.status)) r.inTalk++;
    if (c.status !== "found" && c.status !== "rejected" && (!r.lastActivity || c.updated_at > r.lastActivity)) r.lastActivity = c.updated_at;
  }
  return { ok: true, rows: ids.map((id) => by.get(id)!) };
}

// ── 대화에 사람이 직접 한마디 보내기 ──────────────────────────────────────────
// 대화가 이미 열린 상대에게만(첫 DM은 '발송 전 확인'으로 보낸다).
const MANUAL_OK = ["dm_sent", "negotiating", "agreed", "scheduled", "approved"];
const langOf = (c: Pick<SeedingCandidate, "language" | "platform" | "country">) => c.language || PLATFORM[c.platform]?.defaultLang || langForCountry(c.country);

/** 한국어로 쓴 글을 상대 언어로 옮겨 돌려준다(저장하지 않는다 — 미리보기용). */
export async function previewManagerMessage(storeId: string, candidateId: string, textKo: string): Promise<{ ok: true; text: string; back_ko: string; lang: string } | { ok: false; error: string }> {
  const auth = await authStore(storeId);
  if ("error" in auth) return { ok: false, error: auth.error };
  const ko = textKo.trim();
  if (!ko) return { ok: false, error: "보낼 말을 적어 주세요." };
  if (ko.length > 800) return { ok: false, error: "800자 안으로 줄여 주세요." };
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return { ok: false, error: "AI 키가 설정되지 않았어요." };
  const [{ data: c }, { data: store }, { data: history }] = await Promise.all([
    auth.supabase.from("seeding_candidates").select("*").eq("id", candidateId).eq("store_id", storeId).maybeSingle(),
    auth.supabase.from("stores").select("name").eq("id", storeId).maybeSingle(),
    auth.supabase.from("seeding_messages").select("direction, text, sent_at").eq("candidate_id", candidateId).order("sent_at"),
  ]);
  if (!c) return { ok: false, error: "상대를 찾지 못했어요." };
  if (!MANUAL_OK.includes(c.status)) return { ok: false, error: "대화가 열려 있는 상대에게만 직접 보낼 수 있어요." };
  const lang = langOf(c as SeedingCandidate);
  const t = await translateManagerMessage({ textKo: ko, lang, storeName: store?.name ?? "매장", history: history ?? [] }, apiKey);
  if (!t) return { ok: false, error: "번역하지 못했어요. 잠시 뒤 다시 눌러 주세요." };
  return { ok: true, text: t.text, back_ko: t.back_ko, lang };
}

/** 미리보기로 확인한 글을 보내기 대기에 올린다 — 작업기가 다음 회차에 그 글 그대로 보낸다. */
export async function queueManagerMessage(storeId: string, candidateId: string, text: string, textKo: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const auth = await authStore(storeId);
  if ("error" in auth) return { ok: false, error: auth.error };
  const body = text.trim();
  if (!body) return { ok: false, error: "보낼 글이 비어 있어요." };
  if (body.length > 2000) return { ok: false, error: "글이 너무 길어요." };
  const { data: c } = await auth.supabase.from("seeding_candidates").select("status, language, platform, country, manager_msg").eq("id", candidateId).eq("store_id", storeId).maybeSingle();
  if (!c) return { ok: false, error: "상대를 찾지 못했어요." };
  if (!MANUAL_OK.includes(c.status)) return { ok: false, error: "대화가 열려 있는 상대에게만 직접 보낼 수 있어요." };
  if (c.manager_msg) return { ok: false, error: "아직 안 나간 글이 있어요. 그 글이 나가거나 취소한 뒤 다시 보내 주세요." };
  if (foreignFragments(body, langOf(c as SeedingCandidate)).length > 0) return { ok: false, error: "보낼 글에 한글이 섞여 있어요. 다시 번역해 주세요." };
  const now = new Date().toISOString();
  const { error } = await auth.supabase
    .from("seeding_candidates")
    .update({ manager_msg: body, manager_msg_ko: textKo.trim().slice(0, 800) || null, manager_msg_at: now, manager_msg_by: auth.userId, updated_at: now })
    .eq("store_id", storeId)
    .eq("id", candidateId);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/** 보내기 대기 중인 글을 거둔다(이미 나간 글은 되돌릴 수 없다). */
export async function cancelManagerMessage(storeId: string, candidateId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const auth = await authStore(storeId);
  if ("error" in auth) return { ok: false, error: auth.error };
  const { error } = await auth.supabase
    .from("seeding_candidates")
    .update({ manager_msg: null, manager_msg_ko: null, manager_msg_at: null, manager_msg_by: null, updated_at: new Date().toISOString() })
    .eq("store_id", storeId)
    .eq("id", candidateId);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
