// 인스타 인플루언서 시딩 — 공용 상수·AI 대화.
// 흐름: found → (지점장 DM 승인) dm_approved → dm_sent → negotiating → agreed → scheduled
//       → (지점장 결정) approved | declined → done.   그 외 rejected / no_reply / failed.
import type { SeedingCandidate, SeedingCandidateStatus, SeedingMessage, SeedingPlatform, SeedingSettings, SeedingTerms } from "@/lib/types";

const CLAUDE_MODEL = "claude-sonnet-5";

export const STATUS_LABEL: Record<SeedingCandidateStatus, string> = {
  found: "발견",
  rejected: "제외",
  dm_approved: "DM 발송 대기",
  dm_sent: "DM 보냄",
  negotiating: "대화 중",
  agreed: "조건 합의",
  scheduled: "일정 제안 · 결정 대기",
  approved: "진행 확정",
  declined: "보류",
  done: "방문 완료",
  no_reply: "답 없음",
  failed: "실패",
};

export const STATUS_TONE: Record<SeedingCandidateStatus, "gray" | "blue" | "amber" | "green" | "red" | "purple"> = {
  found: "blue",
  rejected: "gray",
  dm_approved: "amber",
  dm_sent: "amber",
  negotiating: "amber",
  agreed: "purple",
  scheduled: "purple",
  approved: "green",
  declined: "gray",
  done: "green",
  no_reply: "gray",
  failed: "red",
};

/** ISO 국가 코드 → DM 언어·표시 이름 */
export const COUNTRY: Record<string, { name: string; lang: string; flag: string }> = {
  KR: { name: "한국", lang: "ko", flag: "🇰🇷" },
  JP: { name: "일본", lang: "ja", flag: "🇯🇵" },
  US: { name: "미국", lang: "en", flag: "🇺🇸" },
  GB: { name: "영국", lang: "en", flag: "🇬🇧" },
  AU: { name: "호주", lang: "en", flag: "🇦🇺" },
  CA: { name: "캐나다", lang: "en", flag: "🇨🇦" },
  SG: { name: "싱가포르", lang: "en", flag: "🇸🇬" },
  PH: { name: "필리핀", lang: "en", flag: "🇵🇭" },
  CN: { name: "중국", lang: "zh", flag: "🇨🇳" },
  TW: { name: "대만", lang: "zh-TW", flag: "🇹🇼" },
  HK: { name: "홍콩", lang: "zh-HK", flag: "🇭🇰" },
  TH: { name: "태국", lang: "th", flag: "🇹🇭" },
  VN: { name: "베트남", lang: "vi", flag: "🇻🇳" },
  ID: { name: "인도네시아", lang: "id", flag: "🇮🇩" },
  MY: { name: "말레이시아", lang: "en", flag: "🇲🇾" },
  FR: { name: "프랑스", lang: "fr", flag: "🇫🇷" },
  DE: { name: "독일", lang: "de", flag: "🇩🇪" },
  ES: { name: "스페인", lang: "es", flag: "🇪🇸" },
  IT: { name: "이탈리아", lang: "it", flag: "🇮🇹" },
  RU: { name: "러시아", lang: "ru", flag: "🇷🇺" },
  AE: { name: "UAE", lang: "ar", flag: "🇦🇪" },
};

export const PLATFORM: Record<SeedingPlatform, { label: string; short: string; profileUrl: (handle: string) => string; defaultLang: string | null; color: string }> = {
  instagram: { label: "인스타그램", short: "IG", profileUrl: (h) => `https://www.instagram.com/${h}/`, defaultLang: null, color: "bg-pink-50 text-pink-700" },
  tiktok: { label: "틱톡", short: "TikTok", profileUrl: (h) => `https://www.tiktok.com/@${h}`, defaultLang: null, color: "bg-gray-900 text-white" },
  // 샤오홍슈는 아이디 대신 사용자 id(프로필 주소의 끝)로 연다. 언어는 중국어 기본.
  xiaohongshu: { label: "샤오홍슈", short: "RED", profileUrl: (h) => `https://www.xiaohongshu.com/user/profile/${h}`, defaultLang: "zh", color: "bg-red-50 text-red-700" },
};
export const PLATFORM_KEYS = Object.keys(PLATFORM) as SeedingPlatform[];

/** 시딩 대상 나라 — 대표님 결정(2026-12-03): 근거리 방한 관광객인 일본·대만·태국·중국만. 나머지는 추적도 어렵고 방한 전환이 낮다. */
export const TARGET_COUNTRIES = ["JP", "TW", "TH", "CN"] as const;
// 설정 화면에서 고를 수 있는 나라 — 해외 대상 4개국 + 국내(근처 지역 계정을 찾는 매장용)
export const COUNTRY_CHOICE_KEYS = [...TARGET_COUNTRIES, "KR"] as const;

export const LANG_NAME: Record<string, string> = {
  ko: "한국어", ja: "일본어", en: "영어", zh: "중국어(간체)", "zh-TW": "중국어(번체)", "zh-HK": "광둥어/번체",
  th: "태국어", vi: "베트남어", id: "인도네시아어", fr: "프랑스어", de: "독일어", es: "스페인어", it: "이탈리아어", ru: "러시아어", ar: "아랍어",
};

export function langForCountry(country: string | null | undefined): string {
  return (country && COUNTRY[country.toUpperCase()]?.lang) || "en";
}

/** 최근 영상 조회수의 중앙값. 원자료가 6개 이상이면 그걸로, 아니면 저장된 대표값(예전 후보는 중앙값이 들어 있다). */
export function medianViewsOf(c: Pick<SeedingCandidate, "recent_reels" | "avg_reel_views"> | null | undefined): number | null {
  if (!c) return null;
  const v = (c.recent_reels ?? []).map((r) => r.views).filter((x): x is number => typeof x === "number").sort((a, b) => a - b);
  if (v.length < 6) return c.avg_reel_views ?? null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : Math.round((v[m - 1] + v[m]) / 2);
}

/** 이 사람에게 줄 고정 보수(원) — 중앙값 조회수 구간으로 정한다. 해당 없으면 0. */
export function feeFor(s: SeedingSettings, c: (Pick<SeedingCandidate, "recent_reels" | "avg_reel_views"> & { track?: SeedingCandidate["track"] }) | null | undefined): number {
  // 루키 트랙은 현금 고정 보수가 없다(식사권 + 조회수 보너스만).
  if (c?.track === "rookie") return 0;
  const m = medianViewsOf(c) ?? 0;
  if ((s.fee_tier2_krw ?? 0) > 0 && m >= (s.fee_tier2_views ?? 0) && (s.fee_tier2_views ?? 0) > 0) return s.fee_tier2_krw;
  if ((s.fee_tier1_krw ?? 0) > 0 && m >= (s.fee_tier1_views ?? 0) && (s.fee_tier1_views ?? 0) > 0) return s.fee_tier1_krw;
  return 0;
}

export const TRACK: Record<"rookie" | "creator", { label: string; color: string; hint: string }> = {
  creator: { label: "크리에이터", color: "bg-violet-100 text-violet-800", hint: "검증된 조회수 — 식사권 + 현금 고정 보수 + 조회수 보너스" },
  rookie: { label: "루키", color: "bg-sky-100 text-sky-800", hint: "가능성 — 식사권 + 조회수 보너스(현금 없음)" },
};
/** 트랙을 한눈에 가르는 왼쪽 색 띠(카드·표 줄). */
export const TRACK_BAR: Record<"rookie" | "creator", string> = { creator: "border-l-4 border-l-violet-500", rookie: "border-l-4 border-l-sky-400" };
export const trackBar = (c: { track?: "rookie" | "creator" | null }) => (c.track ? TRACK_BAR[c.track] : "");

/** 이 매장이 투트랙을 쓰는가(루키 기준이 켜져 있는가). 아니면 예전처럼 기준 하나로 찾고 트랙 표시를 붙이지 않는다. */
export const isTwoTrack = (s: Pick<SeedingSettings, "rookie_min_views">) => (s.rookie_min_views ?? 0) > 0;

/** 새 후보가 어느 트랙인지. 크리에이터 기준을 넘으면 creator, 아니고 루키 기준을 넘으면 rookie, 둘 다 아니면 null(받지 않는다). */
export function trackFor(s: SeedingSettings, c: Pick<SeedingCandidate, "recent_reels" | "avg_reel_views" | "followers">): "rookie" | "creator" | null {
  const fol = c.followers ?? 0;
  const avg = c.avg_reel_views ?? 0;
  const med = medianViewsOf(c) ?? 0;
  const within = (min: number, max: number) => fol >= (min ?? 0) && (!((max ?? 0) > 0) || fol <= max);
  if (within(s.min_followers, s.max_followers) && avg >= (s.min_reel_views ?? 0) && med >= (s.min_median_views ?? 0)) return "creator";
  if ((s.rookie_min_views ?? 0) > 0 && within(s.rookie_min_followers, s.rookie_max_followers) && avg >= s.rookie_min_views) return "rookie";
  return null;
}

/** 작업기에 줄 '찾는 기준' — 두 트랙을 모두 덮는 넓은 범위(작업기는 넓게 찾아 올리고, 트랙은 서버가 나눈다). */
export function searchSettings(s: SeedingSettings): SeedingSettings {
  if (!((s.rookie_min_views ?? 0) > 0)) return s;
  const noCap = !((s.max_followers ?? 0) > 0) || !((s.rookie_max_followers ?? 0) > 0);
  return {
    ...s,
    min_followers: Math.min(s.min_followers ?? 0, s.rookie_min_followers ?? 0),
    max_followers: noCap ? 0 : Math.max(s.max_followers, s.rookie_max_followers),
    min_reel_views: Math.min(s.min_reel_views ?? 0, s.rookie_min_views),
  };
}

export function defaultTerms(s: SeedingSettings, c?: (Pick<SeedingCandidate, "recent_reels" | "avg_reel_views"> & { track?: SeedingCandidate["track"] }) | null): SeedingTerms {
  return {
    fee_krw: c ? feeFor(s, c) || null : null,
    meal_krw: s.offer_meal_krw,
    collab: s.offer_collab,
    // 선택 사항이면 상대가 고르기 전까지는 '허락 안 함'으로 둔다
    secondary_use: s.offer_secondary_use && !optionalSecondary(s),
    secondary_use_months: s.offer_secondary_use ? s.secondary_use_months : null,
    secondary_use_scope: s.offer_secondary_use ? s.secondary_use_scope : null,
    bonus_views: s.bonus_views,
    bonus_krw: s.bonus_krw,
    ...stepTerms(s),
  };
}

/** 2차 가공이 선택 사항인가(허락한 사람에게만 보너스). */
export const optionalSecondary = (s: SeedingSettings) => !!s.offer_secondary_use && !!s.secondary_optional;

/** 구간 보너스 조건은 설정값 그대로 — 협상 대상이 아니다. */
function stepTerms(s: SeedingSettings) {
  const on = (s.bonus_step_views ?? 0) > 0 && (s.bonus_step_krw ?? 0) > 0;
  return { bonus_step_views: on ? s.bonus_step_views : null, bonus_step_krw: on ? s.bonus_step_krw : null, bonus_cap_krw: (s.bonus_total_cap_krw ?? 0) > 0 ? s.bonus_total_cap_krw : null, bonus_needs_secondary: optionalSecondary(s) ? true : null };
}

/** 조회수에 따라 줘야 할 보너스(원). 기준 미달이면 0. */
export function bonusFor(t: SeedingTerms | null | undefined, views: number | null | undefined): number {
  if (!t || views == null || !(t.bonus_views > 0) || views < t.bonus_views) return 0;
  if (t.bonus_needs_secondary && !t.secondary_use) return 0; // 2차 가공을 허락하지 않았으면 보너스 없음
  let krw = t.bonus_krw || 0;
  if (t.bonus_step_views && t.bonus_step_krw) krw += Math.floor((views - t.bonus_views) / t.bonus_step_views) * t.bonus_step_krw;
  return t.bonus_cap_krw ? Math.min(krw, t.bonus_cap_krw) : krw;
}

/** 보너스 조건을 한 줄로. */
export function bonusLabel(t: SeedingTerms): string {
  const n = (v: number) => v.toLocaleString("ko-KR");
  let out = `${n(t.bonus_views)}회 이상이면 ${n(t.bonus_krw)}원`;
  if (t.bonus_step_views && t.bonus_step_krw) out += `, 이후 ${n(t.bonus_step_views)}회마다 ${n(t.bonus_step_krw)}원 추가`;
  if (t.bonus_cap_krw) out += ` (총 ${n(t.bonus_cap_krw)}원까지)`;
  if (t.bonus_needs_secondary) out = t.secondary_use ? `${out} — 2차 가공 허락함` : `없음 (2차 가공을 허락하면: ${out})`;
  return out;
}

export const SCOPE_LABEL: Record<"sns" | "ads", string> = { sns: "우리 SNS 재게시만", ads: "우리 SNS 재게시 + 유료 광고 소재" };

/** 비딩 결과를 상한 안으로 자른다 — AI가 상한을 넘겨 약속하는 일을 막는다. */
export function clampTerms(t: SeedingTerms, s: SeedingSettings, feeCap?: number): SeedingTerms {
  return {
    ...t,
    // 고정 보수는 구간 금액을 넘길 수 없다(feeCap 을 주지 않으면 이미 잘린 값을 그대로 둔다).
    fee_krw: feeCap == null ? t.fee_krw ?? null : Math.min(Math.max(0, Math.round(t.fee_krw || 0)), feeCap) || null,
    meal_krw: Math.min(Math.max(0, Math.round(t.meal_krw || 0)), s.max_meal_krw),
    bonus_krw: Math.min(Math.max(0, Math.round(t.bonus_krw || 0)), s.max_bonus_krw),
    bonus_views: Math.max(0, Math.round(t.bonus_views || s.bonus_views)),
    ...stepTerms(s),
  };
}

export const fmtKrw = (n: number | null | undefined) => (n == null ? "-" : `${Math.round(n).toLocaleString("ko-KR")}원`);
export const fmtNum = (n: number | null | undefined) =>
  n == null ? "-" : n >= 10000 ? `${(n / 10000).toFixed(n >= 100000 ? 0 : 1)}만` : n.toLocaleString("ko-KR");

export type DraftStage = "first_dm" | "negotiating" | "agreed" | "scheduled" | "no_deal" | "approved_confirm" | "declined_notice" | "upload_followup";

// ── 일정 역산 ────────────────────────────────────────────────────────────────
// 피크(연휴 시작) ← buffer일 전까지 업로드 ← upload_lead일 전까지 방문 ← negotiation일 전까지 첫 DM
export type Plan = { peak: string; upload_by: string; visit_by: string; bidding_done_by: string; dm_start_by: string };
const DAY = 86_400_000;
export const ymd = (d: Date) => new Date(d.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
const shift = (ymdStr: string, days: number) => ymd(new Date(new Date(`${ymdStr}T00:00:00+09:00`).getTime() + days * DAY));
export function planFor(peakStart: string, p: { buffer_days: number; upload_lead_days: number; negotiation_days: number }): Plan {
  const upload_by = shift(peakStart, -p.buffer_days);
  const visit_by = shift(upload_by, -p.upload_lead_days);
  const bidding_done_by = shift(visit_by, -2); // 방문 이틀 전엔 조건·일정이 확정돼 있어야
  const dm_start_by = shift(bidding_done_by, -p.negotiation_days);
  return { peak: peakStart, upload_by, visit_by, bidding_done_by, dm_start_by };
}
export const daysUntil = (ymdStr: string, todayYmd: string) => Math.round((new Date(`${ymdStr}T00:00:00+09:00`).getTime() - new Date(`${todayYmd}T00:00:00+09:00`).getTime()) / DAY);
export type Urgency = "past" | "now" | "soon" | "ok";
export function urgency(ymdStr: string, todayYmd: string): Urgency {
  const d = daysUntil(ymdStr, todayYmd);
  return d < 0 ? "past" : d <= 2 ? "now" : d <= 7 ? "soon" : "ok";
}

export type DraftResult = {
  reply: string;              // 상대 언어로 쓴 보낼 메시지
  reply_ko: string;           // 지점장용 한국어 번역
  stage: DraftStage;          // AI가 판단한 다음 상태
  terms: SeedingTerms | null; // 지금까지 합의/제안 조건
  visit_at: string | null;    // ISO (KST 기준으로 해석) — 날짜가 정해졐 때만
  visit_party: number | null;
  summary_ko: string;         // 대화 요약(한국어, 2~3문장)
  incoming_ko: string | null; // 상대 마지막 메시지 번역
};

export type DraftInput = {
  storeName: string;
  settings: SeedingSettings;
  candidate: SeedingCandidate;
  history: Pick<SeedingMessage, "direction" | "text" | "sent_at">[];
  /** 방금 들어온 상대 메시지(아직 history에 없을 수 있음) */
  incoming?: string | null;
  /** 지점장이 결정한 뒤 보내는 확정/보류 안내일 때 */
  purpose?: "reply" | "first_dm" | "approved_confirm" | "declined_notice" | "upload_followup";
  /** 업로드 독촉일 때: 방문 며칠 지났는지, 목표 업로드 마감 */
  followup?: { days_since_visit: number; upload_by: string | null } | null;
  todayKst: string; // YYYY-MM-DD
  /** 지금 대화가 놓인 상황(지점장 확인 대기·방문 확정 뒤)에 맞춘 추가 지시 */
  stateNote?: string | null;
};

/**
 * 시딩 DM/답장을 상대 언어로 쓴다. 조건 비딩은 설정의 상한 안에서만, 날짜가 정해지면
 * stage=scheduled 로 돌려 지점장 결정으로 넘긴다. 실패하면 null.
 */
/** 보낼 글에 지정 언어가 아닌 글자가 섞였는지 본다(한국어가 아닌 DM에 한글이 섞이는 일이 실제로 있었다). 섞인 조각을 돌려준다. */
export function foreignFragments(text: string, lang: string): string[] {
  if (lang.startsWith("ko")) return [];
  return [...new Set(text.match(/[가-힣ㄱ-ㅎㅏ-ㅣ]+/g) ?? [])];
}

/** 초안을 받고, 다른 언어 글자가 섞였으면 그 부분을 짚어 최대 2번 다시 쓰게 한다. 끝내 섞이면 null(보내지 않는다). */
/** AI 호출이 일시 오류(과부하)거나 답이 잘려 JSON이 깨지면 한 번 더 시도한다 — 초안 한 건 실패로 발송 회차가 멈추거나 답장이 밀리지 않게. */
export async function draftSeedingMessage(input: DraftInput, apiKey: string): Promise<DraftResult | null> {
  for (let i = 0; i < 3; i++) {
    const d = await draftSeedingMessageOnce(input, apiKey).catch(() => null);
    if (d) return d;
    await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
  }
  return null;
}

async function draftSeedingMessageOnce(input: DraftInput, apiKey: string): Promise<DraftResult | null> {
  const c = input.candidate;
  const lang = c.language || PLATFORM[c.platform]?.defaultLang || langForCountry(c.country);
  let fixNote = "";
  for (let i = 0; i < 3; i++) {
    const d = await draftOnce(input, apiKey, fixNote);
    if (!d) return null;
    const bad = foreignFragments(d.reply, lang);
    if (bad.length === 0) return d;
    fixNote = `\n[다시 쓰기] 방금 쓴 reply에 한글이 섞였다: ${bad.map((b) => `"${b}"`).join(", ")}. reply에는 한글을 한 글자도 쓰지 말고 전부 ${LANG_NAME[lang] ?? lang}로 옮겨 처음부터 다시 써라(지명 옥수는 그 언어 표기로).\n`;
  }
  return null;
}

async function draftOnce(input: DraftInput, apiKey: string, fixNote: string): Promise<DraftResult | null> {
  const { settings: s, candidate: c } = input;
  const lang = c.language || PLATFORM[c.platform]?.defaultLang || langForCountry(c.country);
  const pf = PLATFORM[c.platform]?.label ?? c.platform;
  const ko = lang.startsWith("ko");
  const opt = optionalSecondary(s);
  const secDetail = `게시 후 ${s.secondary_use_months}개월 동안 ${SCOPE_LABEL[s.secondary_use_scope]}${s.secondary_use_credit ? ", 재사용 시 원작자 아이디 표기" : ""}`;
  const secondary = opt
    ? `선택 사항(필수 아님) — 상대가 원하면 고르는 추가 제안이다. 허락 내용: ${secDetail}. 허락하면 그 대가로 아래 조회수 보너스를 준다(terms.secondary_use=true). 허락하지 않아도 식사권만으로 그대로 진행하며 그때는 보너스가 없다(terms.secondary_use=false). 강요하거나 여러 번 권하지 말 것. 상대가 아직 고르지 않았으면 terms.secondary_use=false.`
    : s.offer_secondary_use
    ? `요청 — 게시 후 ${s.secondary_use_months}개월 동안 ${SCOPE_LABEL[s.secondary_use_scope]}${s.secondary_use_credit ? ", 재사용 시 원작자 아이디 표기" : ""}. 상대가 광고 사용을 거부하면 'SNS 재게시만'으로 물러나고, 그것도 거부하면 2차 가공 없이 진행 가능(그때 terms.secondary_use=false).`
    : "요청 안 함";
  const current0 = c.agreed_terms ?? c.proposed_terms ?? null;
  // 고정 보수: 조건이 이미 굳은 대화(합의·일정·확정)는 그때 조건 그대로, 그 전이면 이 사람 구간 금액.
  const termsLocked = ["agreed", "scheduled", "approved", "done", "declined"].includes(c.status);
  const fee = termsLocked ? current0?.fee_krw ?? 0 : feeFor(s, c);
  const base = { ...defaultTerms(s), fee_krw: fee || null };
  const current = current0 ?? base;
  const purpose = input.purpose ?? (input.history.length === 0 ? "first_dm" : "reply");
  const won = (v: number) => `${v.toLocaleString("ko-KR")}원`;
  const med = medianViewsOf(c);
  const feeRule = fee > 0
    ? `[현금 고정 보수 — 먼저 꺼내지 않는다, 상대 호가의 1/5에서 시작, 한도 ${won(fee)}]
이 사람에게 쓸 수 있는 현금 고정 보수 한도는 ${won(fee)}이다(내부 정보 — 한도라는 말이나 이 숫자가 '최대'라는 사실을 상대에게 밝히지 않는다). 식사권과 조회수 보너스 숫자는 위 상한 그대로다.
(0) 첫 DM과, 상대가 돈 이야기를 꺼내지 않은 대화에서는 현금을 말하지 않는다(terms.fee_krw=0). 상대가 기존 조건(식사권·보너스)으로 하겠다고 하면 그대로 진행한다.
(1) 상대가 금액을 말하지 않고 "예산이 있느냐", "유료만 한다"고만 하면 우리가 먼저 숫자를 내지 않는다 — "보통 릴스 1편을 어느 정도로 진행하시는지" 상대 단가를 먼저 묻는다.
(2) 상대가 금액을 말하면(외화는 원화로 어림 환산: 엔×9, 대만달러×44, 바트×40, 위안×190, 홍콩달러×180, 미국달러×1,400) 우리 첫 현금 제시는 그 금액의 1/5이다(만원 단위로 반올림, 최소 10,000원). 단 ${won(fee)}을 넘으면 ${won(fee)}으로 한다. 예: 30만원을 부르면 6만원, 3만엔(약 27만원)이면 5만원, 100만원이면 ${won(Math.min(fee, 200000))}.
(3) 상대가 그 금액을 거절하거나 다시 높게 부르면 한 번만 올린다: 우리 첫 제시와 ${won(fee)} 사이에서 올려 '최종 조건'으로 내고(최대 ${won(fee)}), 식사권·보너스 카드를 함께 붙인다. 그 위로는 절대 올리지 않는다(예외·"이번만"·"확인해 보겠다" 금지).
(4) 먼저 상대를 냉정하게 판단한다(판단 내용은 summary_ko에만 쓰고 reply에는 쓰지 않는다): 통상 조회수는 중앙값 ${med ?? "?"}회 · 평균 ${c.avg_reel_views ?? "?"}회 · 최고 ${c.max_reel_views ?? "?"}회 · 팔로워 ${c.followers ?? "?"}. 평균이 중앙값보다 크게 높으면 한두 편이 터진 것이지 매번 그만큼 나오는 계정이 아니다. 상대 호가가 통상 조회수에 비해 높은지, 값을 한 번 불러 보는 것인지 가늠한다. 한국에 살아 방문이 쉬운 사람은 들이는 품이 적다.
(5) 낮은 금액을 내밀 때의 설득 논리(사실만, 2~3개를 골라 짧게):
 - 우리는 광고 대행 예산이 아니라 매장이 직접 하는 소규모 협업이고, 고정 보수는 작게 두는 대신 성과(조회수)에 따라 더 드리는 구조다.
 - 받는 것 전체: 고정 보수 + 식사권(동반 포함) + 2차 가공을 허락하면 조회수 보너스 최대 ${won(base.bonus_cap_krw ?? base.bonus_krw ?? 0)}. 조회수에 자신 있는 분일수록 유리하다(상대가 "내 영상은 잘 나온다"고 하면: 그렇다면 보너스로 더 가져가시면 된다).
 - 부담이 작다: 릴스 1편, 한 번 방문, 대본 강요 없음(위 제안에 없는 조건을 지어내지 않는다).
(6) 금지: 거짓 근거(다른 인플루언서가 이 금액에 했다, 자리가 얼마 안 남았다, 오늘까지만), 상대 계정을 깎아내리는 말, 사과 반복. 담백하고 단호하게, 존중하는 말투로.
(7) 두 번 제시(첫 제시 + 최종 조건)한 뒤에도 상대가 더 높은 금액을 고집하면 미련 없이 정리한다(stage=no_deal). 상대가 우리 제시 이하로 내려오면 바로 합의한다.
(8) 지급 방법·시기를 물으면 "게시를 확인한 뒤 지급하며, 구체적인 방법은 매장에서 확인해 안내드리겠다"고만 답한다(세금·송금 수수료·지급일을 지어내지 않는다).
terms.fee_krw 에는 지금 우리가 제시했거나 합의한 고정 보수(원)를 숫자로 쓴다(아직 말하지 않았으면 0).`
    : "";
  const hist = input.history
    .slice(-20)
    .map((m) => `${m.direction === "out" ? "[우리]" : "[상대]"} ${m.text}`)
    .join("\n");

  const prompt = `너는 레스토랑 "${input.storeName}"의 인플루언서 협업(시딩) 담당자야. ${pf} DM(쪽지)으로 인플루언서와 대화한다.
오늘(한국): ${input.todayKst}

[매장 소개]
${s.brief || "(소개 미입력 — 매장 이름만으로 정중하게)"}

[상대]
- 플랫폼: ${pf} · 아이디: ${c.ig_handle}${c.display_name ? ` (${c.display_name})` : ""}
- 국가 추정: ${c.country ?? "?"} · 팔로워 ${c.followers ?? "?"} · 최근 릴스 평균 조회수 ${c.avg_reel_views ?? "?"} · 중앙값 ${med ?? "?"} · 최고 ${c.max_reel_views ?? "?"}
- 상대 소개글(우리가 아는 전부): ${c.bio ? JSON.stringify(c.bio.slice(0, 400)) : "(없음)"}${c.resident_hint ? `\n- ${ko ? "지역 근거" : "한국 거주·유학 근거"}: ${c.resident_hint}` : ""}
- 반드시 이 언어로 써: ${LANG_NAME[lang] ?? lang} (${lang}). ${ko ? "매장 담당자가 근처에 사는 분께 보내는 정중하고 담백한 존댓말 DM. 광고 문구 같은 과장·느낌표 남발 금지." : "번역투가 아닌 현지 인플루언서에게 보내는 자연스러운 DM 톤."} 이모지는 1~2개까지.

[작성 규칙 — 반드시 지켜]
1. ${ko ? `reply는 한국어로만 쓴다. 매장 이름은 "${input.storeName}" 그대로 쓴다.` : `reply는 지정한 언어 하나로만 쓴다. 한글·스페인어 등 다른 언어 단어를 한 글자도 섞지 않는다(번체 중국어에 간체 글자도 금지). 매장 이름은 로마자 "Jade & Water"로 쓰고 지점명·역 이름만 그 언어로 옮긴다.`}
2. 상대에 대해 지어내지 않는다. 우리는 상대의 영상을 보지 않았다 — 영상 내용·분위기를 본 것처럼 칭찬하지 말고, 이름·직업·가족·성별도 위 소개글에 적혀 있지 않으면 쓰지 않는다. 호칭은 아이디나 소개글에 적힌 이름만. 연락한 이유는 ${ko ? `"매장 근처 지역의 일상·맛집을 올리시는 계정이라서"` : `"한국의 맛집·일상을 소개하는 계정이라서"`} 정도로, 소개글에서 확인되는 것만 말한다${ko ? "(소개글에 '맘'·'육아'가 적혀 있지 않으면 아이·가족 이야기를 꺼내지 않는다)" : ""}.
3. 읽기 쉽게 줄을 나눈다: 인사·소개 1~2문장 → 빈 줄 → 제안 항목을 한 줄에 하나씩 → 빈 줄 → 마무리 질문 한 문장. 한 덩어리 문단 금지. 첫 DM은 600자 안쪽.
4. 금액은 원화 숫자를 정확히 쓰고, ${ko ? "외화 환산은 쓰지 않는다." : `외화 환산은 "약"을 붙여 금액마다 한 번만, 반드시 원화 금액을 다음 값으로 나눠 계산한다(엔 9, 대만달러 44, 바트 40, 위안 190, 홍콩달러 180, 미국달러 1,400 — 예: 60,000원 ≈ 1,400대만달러 ≈ 6,700엔). 어림셈이 틀리면 약속 금액이 달라지니 검산한다.`} 매장 소개에 없는 메뉴·혜택·수상 내역은 쓰지 않는다. "서울에서 가장" 같은 최상급 자랑은 옮기지 말고 사실(수상·방송·메뉴·위치)만 쓴다.
5. 첫 DM의 마무리에는 매장 소개에 적힌 방문 가능 조건(요일·시간대·동반 인원)을 함께 알려주고 가능한 날짜를 묻는다.${ko ? `\n6. 국내 계정은 식사권을 받고 올리는 글에 '광고' 또는 '협찬' 표기가 법으로 의무다. 첫 DM의 제안 항목에 "게시물에 광고·협찬 표기 부탁드립니다"를 한 줄로 넣고, 상대가 표기를 거부하면 진행하지 않는다(stage no_deal).` : ""}

[우리 제안 (기본)]
- 식사권 지원: ${base.meal_krw.toLocaleString("ko-KR")}원${ko ? "" : " (외화로 쓸 땐 대략 환산해 함께 표기)"}
- 릴스 공동 게시자(collab) 태그: ${base.collab ? "요청" : "요청 안 함"}
- 2차 가공(우리가 콘텐츠를 재사용하는 허락): ${secondary}
- 조회수 보너스(게시 후 30일 조회수 기준${opt ? ", 2차 가공을 허락한 경우에만 지급" : ""}): ${bonusLabel({ ...base, bonus_needs_secondary: null })}${base.bonus_step_views ? ". 구간 추가분(몇 회마다 얼마)과 총액 상한은 고정이라 협상에서 바꾸지 마. 첫 DM에서는 이 세 숫자(기준 조회수와 금액, 이후 구간당 추가 금액, 총액 상한)를 빠짐없이 한 줄로 정확히 쓴다" : ""}
[비딩 상한 — 절대 넘기지 마] 식사권 최대 ${s.max_meal_krw.toLocaleString("ko-KR")}원, 기준 조회수 달성 보너스(첫 구간 금액)는 최대 ${s.max_bonus_krw.toLocaleString("ko-KR")}원까지만 올릴 수 있다. 이 숫자는 첫 구간 금액의 한도이지 보너스 총액 상한이 아니다 — 위 제안에 적힌 추가 구간·총액 상한은 그대로 두고, 올리지도 낮추지도 말고, 다른 숫자로 바꿔 말하지 마라. 상대가 그 이상을 요구하면 [비딩 순서]대로 상한 안에서 두 번 역제안하고, 그래도 안 되면 stage를 no_deal로.
${feeRule}
[현재 조건] ${JSON.stringify(current)}

[지금까지 대화]
${hist || "(없음)"}
${input.incoming ? `\n[방금 들어온 상대 메시지]\n${input.incoming}` : ""}

[이번에 할 일: ${purpose}]
${
  purpose === "first_dm"
    ? `첫 DM. 짧게(5~7문장): 누구인지, 왜 이 사람인지(소개글에서 확인되는 것만), ${opt ? "기본 제안(식사권을 드리고 릴스 1편 게시를 부탁)을 먼저 쓰고, 그 아래에 '선택 사항'이라고 분명히 구분해 2차 가공 허락 시 받는 조회수 보너스를 쓴다. 요청하지 않는 항목(위에 '요청 안 함')은 아예 언급하지 않는다" : "제안 항목을 한 줄씩(위에 '요청 안 함'인 항목은 언급하지 않는다)"}, 관심 있으면 방문 가능한 날짜를 알려달라고 마무리.`
    : purpose === "approved_confirm"
      ? "지점장이 진행을 확정했다. 합의 조건과 방문 일시를 다시 정리해 확정 안내를 보내고, 당일 매장에서 이름을 말하면 된다고 안내. stage는 approved_confirm."
      : purpose === "declined_notice"
        ? "지점장이 이번엔 진행하지 않기로 했다. 정중하게 이번 일정은 어렵고 다음 기회에 연락하겠다고 안내. stage는 declined_notice."
        : purpose === "upload_followup"
          ? `방문한 지 ${input.followup?.days_since_visit ?? "?"}일이 지났는데 아직 게시물을 못 봤다. 방문해 줘서 고맙다는 인사 → 게시 예정일을 알려달라는 부탁 → ${input.followup?.upload_by ? `${input.followup.upload_by}까지 올라가면 좋겠다는 이유(연휴 전 노출)` : "가능하면 빨리"} → 올리면 링크를 보내달라(보너스 조회수 확인용). 재촉처럼 들리지 않게 짧고 따뜻하게. stage는 upload_followup.`
          : `상대 메시지에 답한다. 질문엔 답하고, 조건 조정 요구·가격 제시에는 아래 [비딩 순서]대로 상한 안에서 역제안하고, 조건이 맞으면 방문 날짜·시간·인원을 구체적으로 확정해라. 날짜·시간·인원이 모두 정해지면 stage=scheduled 와 visit_at(ISO, 한국시간, 예 2026-12-10T18:30:00+09:00)을 채운다. 조건은 맞는데 날짜만 남았으면 agreed. 아직 조율 중이면 negotiating. 협업 자체를 거절했거나, 두 번 역제안하고도 합의가 안 되면 no_deal. [거절과 가격 제시를 구분해라 — 중요]
(가) 협업 자체를 거절한 경우(관심 없다, 내 계정 주제와 안 맞는다, 한국에 없다·올 계획이 없다, 답하지 말라): 한 번에 받아들이고 감사 인사 2~3문장으로 마무리(stage=no_deal). 다시 권하지 않는다.
(나) 가격·조건을 말한 경우는 거절이 아니라 '첫 호가'다: 자기 단가표를 보냈다, "유료 협업만 한다", "식사 제공만으로는 어렵다", "예산이 있느냐", 원고료 얼마를 달라, "조건이 안 맞는다". 이때 절대 바로 포기하지 마라. 아래 [비딩 순서]대로 최소 두 번은 역제안한 뒤에만 정리할 수 있다. "예산이 없어 어렵다"는 말로 대화를 닫지 말고, 줄 수 있는 것을 숫자로 내밀고 질문으로 끝낸다.
[비딩 순서 — 가진 카드를 한 번에 다 쓰지 말고 단계로]
· 우리가 쓸 수 있는 카드: ${fee > 0 ? `현금 고정 보수(상대 호가의 1/5에서 시작, 한도 ${won(fee)} — [현금 고정 보수] 규칙) / ` : ""}식사권 ${won(base.meal_krw)} → 최대 ${won(s.max_meal_krw)} / 조회수 보너스 첫 구간 ${won(base.bonus_krw)} → 최대 ${won(s.max_bonus_krw)}${base.bonus_cap_krw ? `(총액 상한 ${won(base.bonus_cap_krw)}은 그대로)` : ""} / 2차 가공 요청을 줄이거나 빼 주기(광고 소재 제외, SNS 재게시만) / 방문 날짜·시간·동반 인원을 상대 편한 대로 맞추기.
· [합계 숫자는 이것만 쓴다] 현금으로 받을 수 있는 최대 = ${fee > 0 ? "이번에 제시한 고정 보수 + " : ""}조회수 보너스 총액 상한 ${won(base.bonus_cap_krw ?? s.max_bonus_krw)}${fee > 0 ? "(두 숫자를 정확히 더한다)" : ""}. 식사권은 현금 합계에 더하지 말고 "식사 별도"로 말한다. 첫 구간 보너스를 올려도 총액 상한은 그대로이므로 이 합계는 바뀌지 않는다 — 다른 합계를 계산해 말하지 마라.
· [다른 형태 제안이 있으면 먼저 그것부터] 상대 메시지에 "스토리만 가능", "피드만", "다른 계정으로" 같은 대안이 들어 있으면 reply에서 반드시 그 제안을 짚어 "매장에 확인 후 답드리겠다"고 말하고(무시 금지), 그와 함께 릴스 기준 역제안도 낸다.
· 1차 역제안: 상대 호가를 인정하되(단가표를 봤다, 기준을 이해한다) 금액을 따라가지 않는다. ${fee > 0 ? "상대 호가의 1/5인 고정 보수와 " : ""}식사권을 ${won(Math.min(s.max_meal_krw, Math.max(base.meal_krw, Math.round((base.meal_krw + s.max_meal_krw) / 2 / 10000) * 10000)))}으로 올린 안을 내고, 받는 것 전체 합계와 '영상이 잘 나오면 최대 얼마'를 숫자로 보여 준다. 마지막 문장은 "이 조건이면 가능하실까요? 가능한 날짜를 알려주세요" 같은 질문. "어려우시면 말씀해 주세요"처럼 거절을 권하는 말로 끝내지 않는다.
· 2차 역제안(상대가 여전히 높게 부르거나 망설일 때): 남은 카드를 꺼낸다 — 식사권 최대 ${won(s.max_meal_krw)}, 보너스 첫 구간 최대 ${won(s.max_bonus_krw)}, 상대가 2차 가공을 부담스러워하면 범위를 줄여 준다. "저희가 드릴 수 있는 최종 조건"이라고 분명히 말하고 다시 질문으로 끝낸다.
· 두 번 역제안한 뒤에도 상대가 더 높은 금액을 고집하거나 분명히 거절하면 그때 정리한다(stage=no_deal): 기준을 알려줘 고맙다, 기준이 맞을 때 다시 연락하겠다.
· 상대가 내려온 금액·조건이 우리 상한 안이면 바로 잡는다(합의). 상한을 넘는 약속, 없는 예산을 "알아보겠다"는 말은 금지.
· 다른 형태 제안은 혼자 받아들이지도 거절하지도 않는다. stage=negotiating, terms.note 와 summary_ko 맨 앞에 "[매장 확인 필요] 상대 제안: …"을 적는다.
· 호가가 우리가 줄 수 있는 현금의 5배를 넘어도 1차 역제안은 한 번 한다(비용이 들지 않는다). 그다음 반응이 없거나 거절이면 정리.
${fee > 0 ? "현금은 위 [현금 고정 보수] 규칙을 따른다." : "우리는 현금 원고료를 줄 수 없다 — 그 사실은 한 문장으로만 말하고, 곧바로 위 카드(식사권 상향·보너스 구조)를 숫자로 내민다."} `
}

${fixNote}${input.stateNote ? `\n[지금 상황 — 반드시 지켜라] ${input.stateNote}\n` : ""}
아래 JSON만 출력(설명·코드블록 없이):
{"reply":"보낼 메시지(상대 언어)","reply_ko":"그 메시지의 한국어 번역","stage":"first_dm|negotiating|agreed|scheduled|no_deal|approved_confirm|declined_notice","terms":{"fee_krw":0,"meal_krw":0,"collab":true,"secondary_use":true,"secondary_use_months":${s.secondary_use_months},"secondary_use_scope":"sns|ads","bonus_views":0,"bonus_krw":0,"note":"조건 메모(한국어, 없으면 null)"},"visit_at":null,"visit_party":null,"summary_ko":"지점장용 2~3문장 요약","incoming_ko":"상대 마지막 메시지 한국어 번역(없으면 null)"}`;

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: CLAUDE_MODEL, max_tokens: 4000, thinking: { type: "disabled" }, messages: [{ role: "user", content: prompt }] }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { content?: { type: string; text?: string }[] };
  const text = data.content?.find((c) => c.type === "text")?.text?.trim();
  if (!text) return null;
  try {
    const j = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as Partial<DraftResult> & { terms?: Partial<SeedingTerms> | null };
    if (typeof j.reply !== "string" || !j.reply.trim()) return null;
    const stages: DraftStage[] = ["first_dm", "negotiating", "agreed", "scheduled", "no_deal", "approved_confirm", "declined_notice", "upload_followup"];
    const stage = stages.includes(j.stage as DraftStage) ? (j.stage as DraftStage) : purpose === "first_dm" ? "first_dm" : "negotiating";
    const terms = j.terms
      ? clampTerms(
          {
            fee_krw: purpose === "first_dm" ? 0 : Number(j.terms.fee_krw ?? current.fee_krw ?? 0),
            meal_krw: Number(j.terms.meal_krw ?? current.meal_krw),
            collab: typeof j.terms.collab === "boolean" ? j.terms.collab : current.collab,
            secondary_use: typeof j.terms.secondary_use === "boolean" ? j.terms.secondary_use : current.secondary_use,
            secondary_use_months: typeof j.terms.secondary_use_months === "number" ? j.terms.secondary_use_months : current.secondary_use_months ?? null,
            secondary_use_scope: j.terms.secondary_use_scope === "sns" || j.terms.secondary_use_scope === "ads" ? j.terms.secondary_use_scope : current.secondary_use_scope ?? null,
            bonus_views: Number(j.terms.bonus_views ?? current.bonus_views),
            bonus_krw: Number(j.terms.bonus_krw ?? current.bonus_krw),
            note: typeof j.terms.note === "string" ? j.terms.note : null,
          },
          s,
          fee
        )
      : null;
    const visitAt = typeof j.visit_at === "string" && !Number.isNaN(Date.parse(j.visit_at)) ? new Date(j.visit_at).toISOString() : null;
    return {
      reply: j.reply.trim(),
      reply_ko: typeof j.reply_ko === "string" ? j.reply_ko : "",
      stage: visitAt ? stage : stage === "scheduled" ? "agreed" : stage,
      terms,
      visit_at: visitAt,
      visit_party: typeof j.visit_party === "number" ? j.visit_party : null,
      summary_ko: typeof j.summary_ko === "string" ? j.summary_ko : "",
      incoming_ko: typeof j.incoming_ko === "string" ? j.incoming_ko : null,
    };
  } catch {
    return null;
  }
}

/**
 * 사람이 한국어로 쓴 한마디를 상대 언어로 옮긴다(내용을 보태거나 빼지 않는다).
 * back_ko 는 옮긴 글을 다시 한국어로 풀어 쓴 것 — 보내기 전에 뜻이 맞는지 확인하는 용도. 실패하면 null.
 */
export async function translateManagerMessage(
  input: { textKo: string; lang: string; storeName: string; history: Pick<SeedingMessage, "direction" | "text">[] },
  apiKey: string
): Promise<{ text: string; back_ko: string } | null> {
  const lang = input.lang;
  if (lang.startsWith("ko")) return { text: input.textKo.trim(), back_ko: input.textKo.trim() };
  const hist = input.history.slice(-8).map((m) => `${m.direction === "out" ? "[우리]" : "[상대]"} ${m.text}`).join("\n");
  let fixNote = "";
  for (let i = 0; i < 3; i++) {
    const prompt = `레스토랑 "${input.storeName}" 담당자가 인플루언서에게 DM으로 직접 보낼 한마디를 한국어로 썼다. 이 글을 ${LANG_NAME[lang] ?? lang}(${lang})로 옮겨라.

[규칙]
1. 뜻을 그대로 옮긴다. 내용을 보태거나 빼지 않고, 금액·날짜·시간·인원 숫자는 원문 그대로 쓴다(외화 환산을 새로 붙이지 않는다).
2. 지정한 언어 하나로만 쓴다. 한글을 한 글자도 섞지 않는다. 매장 이름은 로마자 "Jade & Water"로 쓰고 지점명·역 이름만 그 언어로 옮긴다.
3. 번역투가 아닌, 지금까지 대화의 말투에 맞는 자연스럽고 정중한 DM 문장으로 쓴다. 인사말이나 맺음말을 새로 지어 붙이지 않는다.

[지금까지 대화(말투 참고용)]
${hist || "(없음)"}

[옮길 글(한국어)]
${input.textKo.trim()}
${fixNote}
아래 JSON만 출력(설명·코드블록 없이):
{"text":"옮긴 글","back_ko":"옮긴 글을 다시 한국어로 그대로 풀어 쓴 것"}`;
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: CLAUDE_MODEL, max_tokens: 2000, thinking: { type: "disabled" }, messages: [{ role: "user", content: prompt }] }),
    }).catch(() => null);
    if (!res || !res.ok) continue;
    const data = (await res.json()) as { content?: { type: string; text?: string }[] };
    const raw = data.content?.find((c) => c.type === "text")?.text?.trim();
    if (!raw) continue;
    try {
      const j = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1)) as { text?: unknown; back_ko?: unknown };
      if (typeof j.text !== "string" || !j.text.trim()) continue;
      const bad = foreignFragments(j.text, lang);
      if (bad.length === 0) return { text: j.text.trim(), back_ko: typeof j.back_ko === "string" ? j.back_ko.trim() : "" };
      fixNote = `\n[다시 쓰기] 방금 옮긴 글에 한글이 섞였다: ${bad.map((b) => `"${b}"`).join(", ")}. 한글 없이 처음부터 다시 옮겨라.\n`;
    } catch {
      continue;
    }
  }
  return null;
}
