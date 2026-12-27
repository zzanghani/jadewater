export const maxDuration = 60;

import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { sendPush } from "@/lib/webpush";
import { kstDateString } from "@/lib/date";
import { clampTerms, defaultTerms, draftSeedingMessage, fmtKrw, isTwoTrack, langForCountry, planFor, searchSettings, trackFor, ymd, type DraftStage } from "@/lib/seeding";
import type { SeedingCandidate, SeedingCandidateStatus, SeedingPlatform, SeedingReel, SeedingSettings, SeedingTerms } from "@/lib/types";

// 맥미니 인플루언서 시딩 작업기가 부르는 API.
//   GET  → 할 일: 켜진 매장의 검색 조건, DM 보낼 후보(dm_approved), 답장을 확인할 후보(dm_sent/negotiating/agreed),
//          결정 뒤 안내를 보낼 후보(approved/declined 중 아직 안내 안 간 것), 오늘 남은 DM 수,
//          사람이 직접 쓴 한마디(to_manual — text 를 그대로 보내고 sent 에 manual:true 로 보고)
//   POST → found(후보 보고) / draft(보낼 글 받기, AI) / sent(보냈다) / incoming(상대 답 왔다 → AI 답 초안 반환)
//          / status(상태 변경) / error
// 인증: Vault cron_secret(맥미니 .env MACMINI_TOKEN) 또는 Vercel CRON_SECRET. 서비스 키는 이 라우트 밖에서 쓰지 않는다.

type Supa = ReturnType<typeof createServiceClient>;

async function authorized(request: Request, supabase: Supa): Promise<boolean> {
  const authHeader = request.headers.get("authorization") ?? "";
  const { data: dbToken } = await supabase.rpc("attendance_cron_token");
  const accepted = [process.env.CRON_SECRET, dbToken].filter((t): t is string => typeof t === "string" && t.length > 0);
  return accepted.length > 0 && accepted.some((t) => authHeader === `Bearer ${t}`);
}

// 그 매장 지점장(owner, 매장 소속) + 본사 마스터에게 푸시.
async function notifyStore(supabase: Supa, storeId: string, payload: { title: string; body: string; url: string }) {
  const { data: people } = await supabase
    .from("profiles")
    .select("id, store_id, department")
    .eq("role", "owner")
    .eq("status", "approved")
    .is("department", null);
  const ids = (people ?? []).filter((p) => p.store_id === storeId || p.store_id === null).map((p) => p.id);
  if (ids.length === 0) return;
  const { data: subs } = await supabase.from("push_subscriptions").select("*").in("user_id", ids);
  const expired: string[] = [];
  await Promise.all(
    (subs ?? []).map(async (s) => {
      const r = await sendPush({ endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth }, payload);
      if (r.expired) expired.push(s.id);
    })
  );
  if (expired.length) await supabase.from("push_subscriptions").delete().in("id", expired);
}

const todayStartIso = () => new Date(`${kstDateString(0)}T00:00:00+09:00`).toISOString();
void ymd;

export async function GET(request: Request) {
  const supabase = createServiceClient();
  if (!(await authorized(request, supabase))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const [{ data: settings, error }, { data: stores }] = await Promise.all([
    supabase.from("seeding_settings").select("*").eq("enabled", true),
    supabase.from("stores").select("id, name"),
  ]);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const storeName = new Map((stores ?? []).map((s) => [s.id, s.name]));
  const ids = (settings ?? []).map((s) => s.store_id);
  if (ids.length === 0) return NextResponse.json({ stores: [] });

  const [{ data: manual }, { data: work }, { data: sentToday }, { data: targets }, { data: everyone }] = await Promise.all([
    // 사람이 직접 써서 보내기 대기에 올린 글 — 답장 확인보다 먼저 보낸다.
    supabase.from("seeding_candidates").select("*").in("store_id", ids).not("manager_msg", "is", null).in("status", ["dm_sent", "negotiating", "agreed", "scheduled", "approved"]).order("manager_msg_at"),
    supabase
      .from("seeding_candidates")
      .select("*")
      .in("store_id", ids)
      .in("status", ["dm_approved", "dm_sent", "negotiating", "agreed", "approved", "declined"])
      .order("updated_at"),
    supabase.from("seeding_candidates").select("store_id").in("store_id", ids).gte("dm_sent_at", todayStartIso()),
    supabase.from("seeding_targets").select("*").in("store_id", ids).eq("status", "active"),
    // 전 매장의 후보 아이디 — 작업기가 이미 아는 사람을 다시 열어보지 않고(검색 절약), 한 사람이 여러 매장에서 연락받지 않게 한다.
    supabase.from("seeding_candidates").select("store_id, platform, ig_handle, status, resident_hint").limit(5000),
  ]);
  // seed = '비슷한 계정' 꼬리 물기의 출발점으로 쓸 만한 사람(연락했거나, 소개글에 한국 거주·유학 근거가 있는 후보)
  const knownHandles = (everyone ?? []).map((c) => ({
    store_id: c.store_id,
    platform: c.platform,
    handle: c.ig_handle,
    seed: ["dm_sent", "negotiating", "agreed", "scheduled", "approved", "done"].includes(c.status) || (["found", "dm_approved"].includes(c.status) && !!c.resident_hint && !c.resident_hint.includes("게시글")),
  }));
  const targetById = new Map((targets ?? []).map((t) => [t.id, t]));
  const sentCount = new Map<string, number>();
  for (const r of sentToday ?? []) sentCount.set(r.store_id, (sentCount.get(r.store_id) ?? 0) + 1);

  // 결정 뒤 안내가 아직 안 간 후보: 마지막 메시지가 결정 시각보다 앞이면 안내 필요.
  const out = (settings ?? []).map((s) => {
    const mine = (work ?? []).filter((c) => c.store_id === s.store_id);
    const needNotice = mine.filter(
      (c) => (c.status === "approved" || c.status === "declined") && c.decided_at && (!c.last_message_at || c.last_message_at < c.decided_at)
    );
    // 업로드 독촉: 진행 확정 + 방문일 지남 + 업로드 미확인 + (방문 후 lead+3일 경과) + 최근 5일 내 독촉 없음
    const now = Date.now();
    const toFollowup = mine
      .filter((c) => c.status === "approved" && !c.uploaded_at && (c.visited_at || c.visit_at))
      .filter((c) => {
        const visited = new Date((c.visited_at ?? c.visit_at)!).getTime();
        const lead: number = (c.target_id ? targetById.get(c.target_id)?.upload_lead_days : undefined) ?? s.upload_lead_days;
        const due = visited + (lead + 3) * 86_400_000;
        const recentlyAsked = c.followup_at && now - new Date(c.followup_at).getTime() < 5 * 86_400_000;
        return now > due && !recentlyAsked && now - visited < 45 * 86_400_000;
      });
    return {
      store_id: s.store_id,
      store_name: storeName.get(s.store_id) ?? "매장",
      // 작업기는 두 트랙을 덮는 넓은 기준으로 찾아 올리고, 트랙은 서버가 나눈다.
      settings: searchSettings(s),
      dm_remaining_today: Math.max(0, s.daily_dm_cap - (sentCount.get(s.store_id) ?? 0)),
      // 'DM 전 승인'이 켜진 매장은 지점장이 초안을 확인하고 '진행'을 누른 후보만 보낸다.
      // 크리에이터를 먼저 보내고 남는 자리를 루키가 쓴다.
      to_dm: mine.filter((c) => c.status === "dm_approved" && (!s.require_dm_approval || (c.dm_confirmed_at && c.dm_draft))).sort((a, b) => Number(b.track === "creator") - Number(a.track === "creator")).map(slim),
      awaiting_confirm: mine.filter((c) => c.status === "dm_approved" && s.require_dm_approval && !(c.dm_confirmed_at && c.dm_draft)).length,
      // 방문 날짜가 잡힌 뒤(지점장 확인 대기·확정)에도 상대가 말을 걸 수 있다(일정 변경·질문) — 계속 확인한다.
      to_check: mine.filter((c) => ["dm_sent", "negotiating", "agreed", "scheduled", "approved"].includes(c.status)).map(slim),
      to_notice: needNotice.map(slim),
      to_followup: toFollowup.map(slim),
      to_manual: (manual ?? []).filter((c) => c.store_id === s.store_id).map((c) => ({ ...slim(c), text: c.manager_msg as string, text_ko: c.manager_msg_ko ?? "" })),
      known_handles: knownHandles,
    };
  });
  return NextResponse.json({ stores: out });
}

function slim(c: SeedingCandidate) {
  return { id: c.id, platform: c.platform, ig_handle: c.ig_handle, ig_user_id: c.ig_user_id, status: c.status, language: c.language, country: c.country, last_in_at: c.last_in_at, dm_sent_at: c.dm_sent_at, sent_via: c.sent_via ?? null };
}

type FoundItem = {
  platform?: SeedingPlatform;
  ig_handle: string;
  linked_accounts?: Record<string, string> | null;
  ig_user_id?: string | null;
  display_name?: string | null;
  country?: string | null;
  language?: string | null;
  followers?: number | null;
  avg_reel_views?: number | null;
  max_reel_views?: number | null;
  recent_reels?: SeedingReel[] | null;
  bio?: string | null;
  resident_hint?: string | null;
  score?: number | null;
};

async function loadCtx(supabase: Supa, candidateId: string) {
  const { data: c } = await supabase.from("seeding_candidates").select("*").eq("id", candidateId).maybeSingle();
  if (!c) return null;
  const [{ data: s }, { data: store }, { data: history }] = await Promise.all([
    supabase.from("seeding_settings").select("*").eq("store_id", c.store_id).maybeSingle(),
    supabase.from("stores").select("name").eq("id", c.store_id).maybeSingle(),
    supabase.from("seeding_messages").select("direction, text, sent_at").eq("candidate_id", candidateId).order("sent_at"),
  ]);
  if (!s) return null;
  return { c, s: s as SeedingSettings, storeName: store?.name ?? "매장", history: history ?? [] };
}

function nextStatus(stage: DraftStage, current: SeedingCandidateStatus): SeedingCandidateStatus {
  switch (stage) {
    case "first_dm":
      return current;
    case "negotiating":
      return "negotiating";
    case "agreed":
      return "agreed";
    case "scheduled":
      return "scheduled";
    case "no_deal":
      return "declined";
    default:
      return current;
  }
}

export async function POST(request: Request) {
  const supabase = createServiceClient();
  if (!(await authorized(request, supabase))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action ?? "");
  const apiKey = process.env.ANTHROPIC_API_KEY;

  switch (action) {
    // 환경 이전용: 한 매장의 후보를 그대로 내려준다(그린 → 블루로 옮길 때 작업기가 읽어 found 로 다시 올린다).
    case "export": {
      const storeId = String(body.store_id ?? "");
      const { data } = await supabase.from("seeding_candidates").select("*").eq("store_id", storeId).limit(2000);
      const ids = (data ?? []).map((c) => c.id);
      const { data: msgs } = ids.length ? await supabase.from("seeding_messages").select("*").in("candidate_id", ids).order("sent_at").limit(5000) : { data: [] };
      return NextResponse.json({ candidates: data ?? [], messages: msgs ?? [] });
    }

    // 환경 이전용: export 로 받은 후보·대화를 이 환경의 매장(store_id)으로 넣는다. 이미 있는 아이디는 건드리지 않는다.
    case "import": {
      const storeId = String(body.store_id ?? "");
      const { data: s } = await supabase.from("seeding_settings").select("store_id").eq("store_id", storeId).maybeSingle();
      if (!s) return NextResponse.json({ error: "settings not found" }, { status: 404 });
      const rows = Array.isArray(body.candidates) ? (body.candidates as SeedingCandidate[]) : [];
      const msgs = Array.isArray(body.messages) ? (body.messages as { candidate_id: string; direction: string; source: string; text: string; lang: string | null; translated_ko: string | null; sent_at: string }[]) : [];
      let inserted = 0;
      let skipped = 0;
      let messages = 0;
      for (const c of rows) {
        const { data: existing } = await supabase.from("seeding_candidates").select("id").eq("store_id", storeId).eq("platform", c.platform).eq("ig_handle", c.ig_handle).maybeSingle();
        if (existing) {
          skipped++;
          continue;
        }
        // 다른 환경의 사용자·목표 아이디는 여기 없으므로 비운다.
        const { id: oldId, ...rest } = c;
        const { data: created, error } = await supabase
          .from("seeding_candidates")
          .insert({ ...rest, store_id: storeId, decided_by: null, dm_confirmed_by: null, target_id: null })
          .select("id")
          .single();
        if (error || !created) return NextResponse.json({ error: error?.message ?? "insert failed", at: c.ig_handle, inserted }, { status: 500 });
        inserted++;
        const mine = msgs.filter((m) => m.candidate_id === oldId);
        if (mine.length) {
          const { error: me } = await supabase.from("seeding_messages").insert(mine.map((m) => ({ candidate_id: created.id, direction: m.direction as "in" | "out", source: m.source as "ai", text: m.text, lang: m.lang, translated_ko: m.translated_ko, sent_at: m.sent_at })));
          if (me) return NextResponse.json({ error: me.message, at: c.ig_handle, inserted }, { status: 500 });
          messages += mine.length;
        }
      }
      return NextResponse.json({ ok: true, inserted, skipped, messages });
    }

    // 검색 결과 보고. 이미 있는 아이디는 수치만 갱신(상태는 그대로).
    case "found": {
      const storeId = String(body.store_id ?? "");
      const items = Array.isArray(body.items) ? (body.items as FoundItem[]) : [];
      const { data: s } = await supabase.from("seeding_settings").select("*").eq("store_id", storeId).maybeSingle();
      if (!s) return NextResponse.json({ error: "settings not found" }, { status: 404 });
      let inserted = 0;
      let updated = 0;
      let skipped = 0;
      for (const it of items) {
        const handle = String(it.ig_handle ?? "").replace(/^@/, "").trim().toLowerCase();
        if (!handle) continue;
        const platform: SeedingPlatform = it.platform === "tiktok" || it.platform === "xiaohongshu" ? it.platform : "instagram";
        const country = it.country ? String(it.country).toUpperCase() : platform === "xiaohongshu" ? "CN" : null;
        const fields = {
          linked_accounts: it.linked_accounts ?? null,
          ig_user_id: it.ig_user_id ?? null,
          display_name: it.display_name ?? null,
          country,
          language: it.language ?? (platform === "xiaohongshu" ? "zh" : langForCountry(country)),
          followers: it.followers ?? null,
          avg_reel_views: it.avg_reel_views ?? null,
          max_reel_views: it.max_reel_views ?? null,
          recent_reels: it.recent_reels ?? null,
          bio: it.bio ?? null,
          resident_hint: it.resident_hint ? String(it.resident_hint).slice(0, 80) : null,
          score: it.score ?? null,
          updated_at: new Date().toISOString(),
        };
        const { data: existing } = await supabase.from("seeding_candidates").select("id").eq("store_id", storeId).eq("platform", platform).eq("ig_handle", handle).maybeSingle();
        if (existing) {
          await supabase.from("seeding_candidates").update(fields).eq("id", existing.id);
          updated++;
        } else {
          // 새 후보는 크리에이터·루키 어느 한 트랙의 기준을 넘어야 받는다(작업기는 넓게 찾아 올리고 여기서 나눈다).
          const fit = trackFor(s, { recent_reels: it.recent_reels ?? null, avg_reel_views: it.avg_reel_views ?? null, followers: it.followers ?? null });
          // 투트랙을 쓰지 않는 매장은 기준 하나로만 거르고 트랙 표시는 비워 둔다.
          const track = isTwoTrack(s) ? fit : null;
          if (!fit) {
            skipped++;
            continue;
          }
          const { error } = await supabase.from("seeding_candidates").insert({
            store_id: storeId,
            platform,
            ig_handle: handle,
            ...fields,
            track,
            // 지점장 승인이 필요 없으면 바로 발송 대기로.
            status: s.require_dm_approval ? "found" : "dm_approved",
            proposed_terms: defaultTerms(s, { recent_reels: it.recent_reels ?? null, avg_reel_views: it.avg_reel_views ?? null, track }),
          });
          if (!error) inserted++;
        }
      }
      if (inserted > 0 && s.require_dm_approval) {
        const { data: store } = await supabase.from("stores").select("name").eq("id", storeId).maybeSingle();
        await notifyStore(supabase, storeId, {
          title: `${store?.name ?? "매장"} 인플루언서 후보 ${inserted}명`,
          body: "조건에 맞는 인플루언서를 찾았어요. DM을 보낼 사람을 골라 승인해 주세요.",
          url: "/seeding",
        });
      }
      return NextResponse.json({ ok: true, inserted, updated, skipped });
    }

    // 보낼 글을 받는다 (첫 DM, 또는 결정 뒤 안내). 작업기는 이 글을 보낸 뒤 sent 로 보고한다.
    case "draft": {
      if (!apiKey) return NextResponse.json({ error: "ANTHROPIC_API_KEY 없음" }, { status: 500 });
      const ctx = await loadCtx(supabase, String(body.candidate_id ?? ""));
      if (!ctx) return NextResponse.json({ error: "candidate not found" }, { status: 404 });
      const wantFollowup = body.purpose === "upload_followup";
      const purpose = wantFollowup
        ? "upload_followup"
        : ctx.c.status === "approved" ? "approved_confirm" : ctx.c.status === "declined" ? "declined_notice" : ctx.history.length === 0 ? "first_dm" : "reply";
      // 지점장이 확인한 첫 DM 초안이 있으면 새로 쓰지 않고 그 글 그대로 돌려준다.
      if (purpose === "first_dm" && ctx.c.dm_draft && (ctx.c.dm_confirmed_at || !ctx.s.require_dm_approval)) {
        return NextResponse.json({ ok: true, text: ctx.c.dm_draft, text_ko: ctx.c.dm_draft_ko ?? "", lang: ctx.c.language ?? langForCountry(ctx.c.country), purpose, confirmed: true });
      }
      if (purpose === "first_dm" && ctx.s.require_dm_approval) return NextResponse.json({ error: "발송 전 확인(진행)이 아직 안 됐어요" }, { status: 409 });
      let followup: { days_since_visit: number; upload_by: string | null } | null = null;
      if (wantFollowup) {
        const visited = new Date((ctx.c.visited_at ?? ctx.c.visit_at ?? new Date().toISOString())).getTime();
        let uploadBy: string | null = null;
        if (ctx.c.target_id) {
          const { data: t } = await supabase.from("seeding_targets").select("*").eq("id", ctx.c.target_id).maybeSingle();
          if (t) uploadBy = planFor(t.peak_start, t).upload_by;
        }
        followup = { days_since_visit: Math.floor((Date.now() - visited) / 86_400_000), upload_by: uploadBy };
      }
      const d = await draftSeedingMessage({ storeName: ctx.storeName, settings: ctx.s, candidate: ctx.c, history: ctx.history, purpose, followup, todayKst: kstDateString(0) }, apiKey);
      if (!d) return NextResponse.json({ error: "draft failed" }, { status: 502 });
      if (wantFollowup) await supabase.from("seeding_candidates").update({ followup_at: new Date().toISOString() }).eq("id", ctx.c.id);
      return NextResponse.json({ ok: true, text: d.reply, text_ko: d.reply_ko, lang: ctx.c.language ?? langForCountry(ctx.c.country), purpose });
    }

    // 보냈다. 메시지를 기록하고 상태를 올린다.
    case "sent": {
      const ctx = await loadCtx(supabase, String(body.candidate_id ?? ""));
      if (!ctx) return NextResponse.json({ error: "candidate not found" }, { status: 404 });
      const now = new Date().toISOString();
      // 사람이 직접 쓴 한마디를 보냈다 — 세워 둔 글 그대로 기록하고 대기를 비운다. 상태는 바꾸지 않는다.
      if (body.manual === true) {
        if (!ctx.c.manager_msg) return NextResponse.json({ ok: true, skipped: "대기 중인 글 없음" });
        await supabase.from("seeding_messages").insert({ candidate_id: ctx.c.id, direction: "out", source: "manager", text: ctx.c.manager_msg, lang: ctx.c.language, translated_ko: ctx.c.manager_msg_ko, sent_at: now });
        await supabase.from("seeding_candidates").update({ manager_msg: null, manager_msg_ko: null, manager_msg_at: null, manager_msg_by: null, last_message_at: now, updated_at: now }).eq("id", ctx.c.id);
        return NextResponse.json({ ok: true });
      }
      const text = String(body.text ?? "");
      if (text) {
        await supabase.from("seeding_messages").insert({ candidate_id: ctx.c.id, direction: "out", source: "ai", text, lang: ctx.c.language, translated_ko: typeof body.text_ko === "string" ? body.text_ko : null, sent_at: now });
      }
      const patch: Partial<SeedingCandidate> = { last_message_at: now, updated_at: now };
      if (ctx.c.status === "dm_approved") {
        patch.status = "dm_sent";
        patch.dm_sent_at = now;
      }
      if (!ctx.c.sent_via && (body.via === "official" || body.via === "burner")) {
        patch.sent_via = body.via;
      }
      await supabase.from("seeding_candidates").update(patch).eq("id", ctx.c.id);
      return NextResponse.json({ ok: true });
    }

    // 상대 답이 왔다. 기록하고 AI가 답 초안·조건·일정을 판단한다. 작업기는 reply 를 보내고 sent 로 보고.
    case "incoming": {
      if (!apiKey) return NextResponse.json({ error: "ANTHROPIC_API_KEY 없음" }, { status: 500 });
      const ctx = await loadCtx(supabase, String(body.candidate_id ?? ""));
      if (!ctx) return NextResponse.json({ error: "candidate not found" }, { status: 404 });
      // 이미 기록된 글(우리가 보낸 글 포함)은 새 답장으로 치지 않는다 — 작업기가 좌우를 잘못 읽어도 스스로에게 답하지 않게.
      const norm = (t: string) => t.replace(/\s+/g, "").slice(0, 200);
      const known = new Set(ctx.history.map((m) => norm(m.text)));
      const incoming = (Array.isArray(body.messages) ? (body.messages as { text: string; at?: string }[]) : []).filter((m) => typeof m.text === "string" && m.text.trim() && !known.has(norm(m.text)));
      // 지난번에 답 초안이 실패해 상대 글만 기록되고 답이 안 나간 경우: 같은 글이 다시 보고되면 그 글에 대한 답을 다시 만든다(기록은 중복하지 않음).
      let retryText: string | null = null;
      let retryTail = 0;
      if (incoming.length === 0) {
        const tail: string[] = [];
        for (let i = ctx.history.length - 1; i >= 0 && ctx.history[i].direction === "in"; i--) tail.unshift(ctx.history[i].text);
        if (tail.length === 0) return NextResponse.json({ ok: true, reply: null });
        retryText = tail.join("\n");
        retryTail = tail.length;
      }
      const now = new Date().toISOString();
      const stateNote =
        ctx.c.status === "scheduled"
          ? "방문 일정이 잡혀 매장 책임자의 최종 확인을 기다리는 중이다. 아직 '확정됐다'고 말하지 마라. 질문에는 매장 소개에 있는 내용으로 답하고, 상대가 날짜·시간·인원을 바꾸고 싶어 하면 새 일정을 visit_at·visit_party에 담고 '확인 후 다시 연락드리겠다'고 답해라. 제안 조건은 바꾸지 마라. stage는 scheduled."
          : ctx.c.status === "approved"
            ? "방문이 이미 확정됐다(또는 방문을 마쳤다). 질문에는 매장 소개에 있는 내용으로 답해라. 상대가 날짜·시간·인원 변경이나 취소를 말하면 받아들였다고 말하지 말고 '매장에 확인한 뒤 바로 다시 연락드리겠다'고 답해라. 제안 조건은 바꾸지 마라. 게시했다고 알려오면 고맙다고 답해라. stage는 approved_confirm."
            : null;
      const d = await draftSeedingMessage(
        { stateNote, storeName: ctx.storeName, settings: ctx.s, candidate: ctx.c, history: ctx.history.slice(0, ctx.history.length - retryTail), incoming: retryText ?? incoming.map((m) => m.text).join("\n"), purpose: "reply", todayKst: kstDateString(0) },
        apiKey
      );
      // 들어온 메시지 기록(마지막 것만 번역 붙임)
      if (incoming.length > 0) await supabase.from("seeding_messages").insert(
        incoming.map((m, i) => ({
          candidate_id: ctx.c.id,
          direction: "in" as const,
          source: "influencer" as const,
          text: m.text,
          lang: ctx.c.language,
          translated_ko: i === incoming.length - 1 ? d?.incoming_ko ?? null : null,
          sent_at: m.at && !Number.isNaN(Date.parse(m.at)) ? new Date(m.at).toISOString() : now,
        }))
      );
      if (!d) {
        await supabase.from("seeding_candidates").update({ last_in_at: now, last_message_at: now, updated_at: now, worker_note: "AI 답 초안 실패" }).eq("id", ctx.c.id);
        return NextResponse.json({ ok: true, reply: null, error: "draft failed" });
      }
      // 지점장이 이미 결정한 뒤에 온 메시지는 상태를 되돌리지 않는다.
      const locked = ["approved", "declined", "done", "rejected", "scheduled"].includes(ctx.c.status);
      const status = locked ? ctx.c.status : nextStatus(d.stage, ctx.c.status === "dm_sent" ? "negotiating" : ctx.c.status);
      const terms: SeedingTerms | null = !locked && d.terms ? clampTerms(d.terms, ctx.s) : ctx.c.agreed_terms;
      const patch: Partial<SeedingCandidate> = {
        status,
        last_in_at: now,
        last_message_at: now,
        updated_at: now,
        ai_summary: d.summary_ko || ctx.c.ai_summary,
        agreed_terms: terms,
      };
      // 확정된 방문의 일시는 AI가 혼자 바꾸지 않는다(지점장에게 알리기만 한다).
      if (d.visit_at && ctx.c.status !== "approved") patch.visit_at = d.visit_at;
      if (d.visit_party && ctx.c.status !== "approved") patch.visit_party = d.visit_party;
      if (ctx.c.status === "scheduled" || ctx.c.status === "approved") {
        await notifyStore(supabase, ctx.c.store_id, {
          title: `${ctx.storeName} 인플루언서 메시지`,
          body: `${ctx.c.platform === "instagram" ? "@" : ""}${ctx.c.ig_handle} · ${(d.incoming_ko || d.summary_ko || "새 메시지가 왔어요").slice(0, 80)}`,
          url: "/seeding",
        });
      }
      if (status === "scheduled" && ctx.c.status !== "scheduled") {
        patch.notified_at = now;
        await notifyStore(supabase, ctx.c.store_id, {
          title: `${ctx.storeName} 인플루언서 방문 제안`,
          body: `${ctx.c.platform === "instagram" ? "@" : ""}${ctx.c.ig_handle} · ${d.visit_at ? new Date(d.visit_at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "일정 미정"} · 식사권 ${fmtKrw(terms?.meal_krw)} — 진행할지 결정해 주세요.`,
          url: "/seeding",
        });
      }
      await supabase.from("seeding_candidates").update(patch).eq("id", ctx.c.id);
      // 지점장 결정 대기 상태로 넘어갔으면 "확인 후 연락드릴게요" 식 답만 보내고 멈춘다 — AI 초안이 그 역할을 하도록 stage=scheduled 글은 그대로 보낸다.
      return NextResponse.json({ ok: true, reply: d.reply, reply_ko: d.reply_ko, status });
    }

    // 작업기가 판단한 상태 변경 (no_reply, failed, done 등)
    case "status": {
      const id = String(body.candidate_id ?? "");
      const status = String(body.status ?? "") as SeedingCandidateStatus;
      const allowed: SeedingCandidateStatus[] = ["no_reply", "failed", "done", "dm_sent", "negotiating"];
      if (!allowed.includes(status)) return NextResponse.json({ error: "status not allowed" }, { status: 400 });
      await supabase
        .from("seeding_candidates")
        .update({ status, worker_note: typeof body.note === "string" ? body.note : null, updated_at: new Date().toISOString() })
        .eq("id", id);
      return NextResponse.json({ ok: true });
    }

    // 작업기가 상대 계정에서 우리 매장 게시물을 발견했을 때
    case "uploaded": {
      const id = String(body.candidate_id ?? "");
      const { data: c } = await supabase.from("seeding_candidates").select("visited_at, visit_at, store_id, ig_handle").eq("id", id).maybeSingle();
      if (!c) return NextResponse.json({ error: "candidate not found" }, { status: 404 });
      const now = new Date().toISOString();
      await supabase
        .from("seeding_candidates")
        .update({ status: "done", uploaded_at: typeof body.at === "string" ? body.at : now, upload_url: typeof body.url === "string" ? body.url : null, upload_views: typeof body.views === "number" ? body.views : null, visited_at: c.visited_at ?? c.visit_at ?? now, updated_at: now })
        .eq("id", id);
      const { data: store } = await supabase.from("stores").select("name").eq("id", c.store_id).maybeSingle();
      await notifyStore(supabase, c.store_id, { title: `${store?.name ?? "매장"} 인플루언서 게시물 올라옴`, body: `${c.ig_handle} 콘텐츠가 올라왔어요. 조회수 추이를 확인해 보세요.`, url: "/seeding" });
      return NextResponse.json({ ok: true });
    }

    case "error": {
      const id = typeof body.candidate_id === "string" ? body.candidate_id : null;
      console.error("[seeding-worker]", body.message ?? "", id ?? "");
      if (id) await supabase.from("seeding_candidates").update({ worker_note: String(body.message ?? "오류"), updated_at: new Date().toISOString() }).eq("id", id);
      return NextResponse.json({ ok: true });
    }

    default:
      return NextResponse.json({ error: `unknown action: ${action}` }, { status: 400 });
  }
}
