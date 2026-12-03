"use server";

import { createClient } from "@/lib/supabase/server";
import { defaultTerms } from "@/lib/seeding";
import type { SeedingCandidate, SeedingMessage, SeedingSettings } from "@/lib/types";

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

export type SeedingData = { settings: SeedingSettings; candidates: SeedingCandidate[] };

export async function loadSeeding(storeId: string): Promise<{ ok: true; data: SeedingData } | { ok: false; error: string }> {
  const auth = await authStore(storeId);
  if ("error" in auth) return { ok: false, error: auth.error };
  const { supabase } = auth;
  const [{ data: settings }, { data: candidates, error }] = await Promise.all([
    supabase.from("seeding_settings").select("*").eq("store_id", storeId).maybeSingle(),
    supabase.from("seeding_candidates").select("*").eq("store_id", storeId).order("updated_at", { ascending: false }).limit(300),
  ]);
  if (error) return { ok: false, error: error.message };
  const s: SeedingSettings =
    settings ??
    ({
      store_id: storeId,
      enabled: false,
      min_followers: 5000,
      min_reel_views: 20000,
      countries: ["KR", "JP", "US"],
      search_hashtags: [],
      search_locations: [],
      offer_meal_krw: 100000,
      max_meal_krw: 150000,
      offer_collab: true,
      offer_secondary_use: true,
      bonus_views: 100000,
      bonus_krw: 100000,
      max_bonus_krw: 200000,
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
      updated_by: null,
      updated_at: new Date(0).toISOString(),
    } satisfies SeedingSettings);
  return { ok: true, data: { settings: s, candidates: candidates ?? [] } };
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
    min_reel_views: n(input.min_reel_views, 0, 1_000_000_000),
    countries: list(input.countries).map((c) => c.toUpperCase()).slice(0, 10),
    search_hashtags: list(input.search_hashtags).map((h) => h.replace(/^#/, "")),
    search_locations: list(input.search_locations),
    offer_meal_krw: n(input.offer_meal_krw, 0, 10_000_000),
    max_meal_krw: Math.max(n(input.max_meal_krw, 0, 10_000_000), n(input.offer_meal_krw, 0, 10_000_000)),
    offer_collab: !!input.offer_collab,
    offer_secondary_use: !!input.offer_secondary_use,
    bonus_views: n(input.bonus_views, 0, 1_000_000_000),
    bonus_krw: n(input.bonus_krw, 0, 10_000_000),
    max_bonus_krw: Math.max(n(input.max_bonus_krw, 0, 10_000_000), n(input.bonus_krw, 0, 10_000_000)),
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
      ? { status: "dm_approved" as const, proposed_terms: settings ? defaultTerms(settings) : null, updated_at: new Date().toISOString() }
      : { status: "rejected" as const, updated_at: new Date().toISOString() };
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

/** 방문 완료 표시 */
export async function markVisited(storeId: string, id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const auth = await authStore(storeId);
  if ("error" in auth) return { ok: false, error: auth.error };
  const { error } = await auth.supabase.from("seeding_candidates").update({ status: "done", updated_at: new Date().toISOString() }).eq("store_id", storeId).eq("id", id).eq("status", "approved");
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
