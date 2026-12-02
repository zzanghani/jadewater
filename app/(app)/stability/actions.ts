"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { compareGreenToBlue, githubTokenConfigured, mergeGreenIntoBlue, type ReleaseDiff } from "@/lib/github";

export type StabilityActionResult = { error?: string } | undefined;

async function masterUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, error: "로그인이 필요합니다." };
  const { data: profile } = await supabase
    .from("profiles")
    .select("store_id, department")
    .eq("id", user.id)
    .single();
  if (!profile || profile.store_id || profile.department) {
    return { supabase, user: null, error: "대표(마스터) 계정만 쓸 수 있습니다." };
  }
  return { supabase, user, error: null };
}

// 그날 점검 결과를 '확인했어요'로 표시한다. DB 쪽도 RLS(user_is_master)가 한 번 더 막는다.
export async function markReportChecked(date: string): Promise<StabilityActionResult> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "날짜가 올바르지 않습니다." };
  const { supabase, user, error } = await masterUser();
  if (!user) return { error: error ?? "권한이 없습니다." };

  const { error: dbError } = await supabase
    .from("stability_reports")
    .update({ checked_at: new Date().toISOString(), checked_by: user.id })
    .eq("date", date);
  if (dbError) {
    console.error("[markReportChecked]", dbError);
    return { error: "저장 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요." };
  }
  revalidatePath("/stability");
}

// 피드백(고칠 점·궁금한 점)을 남긴다. 다음 아침 점검 루틴이 읽어 반영하고 답을 남긴다.
export async function submitStabilityFeedback(input: {
  reportDate: string | null;
  body: string;
}): Promise<StabilityActionResult> {
  const body = input.body.trim();
  if (!body) return { error: "내용을 적어 주세요." };
  if (body.length > 2000) return { error: "2000자 안으로 적어 주세요." };
  if (input.reportDate && !/^\d{4}-\d{2}-\d{2}$/.test(input.reportDate)) return { error: "날짜가 올바르지 않습니다." };

  const { supabase, user, error } = await masterUser();
  if (!user) return { error: error ?? "권한이 없습니다." };

  const { error: dbError } = await supabase.from("stability_feedback").insert({
    report_date: input.reportDate,
    body,
    created_by: user.id,
  });
  if (dbError) {
    console.error("[submitStabilityFeedback]", dbError);
    return { error: "저장 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요." };
  }
  revalidatePath("/stability");
}

// 대표가 직접 피드백을 '처리됨'으로 닫거나 다시 연다.
export async function setFeedbackStatus(id: string, status: "open" | "done"): Promise<StabilityActionResult> {
  const { supabase, user, error } = await masterUser();
  if (!user) return { error: error ?? "권한이 없습니다." };

  const { error: dbError } = await supabase.from("stability_feedback").update({ status }).eq("id", id);
  if (dbError) {
    console.error("[setFeedbackStatus]", dbError);
    return { error: "저장 중 오류가 발생했습니다." };
  }
  revalidatePath("/stability");
}

// ---------------------------------------------------------------------------
// 블루 반영: 그린(staging)에 쌓인 검수 완료 변경을 블루(main)로 넘긴다.
// 서버가 GitHub API로 staging→main 머지를 수행하면 Vercel이 1~2분 뒤 블루에 배포한다.
// DB 변경 파일(supabase/*.sql)은 코드와 함께 넘어가지 않으므로 화면에서 따로 경고한다.
// ---------------------------------------------------------------------------

export type ReleaseStatus =
  | { ok: true; tokenReady: boolean; diff: ReleaseDiff }
  | { ok: false; tokenReady: boolean; error: string };

export async function loadReleaseStatus(): Promise<ReleaseStatus> {
  const tokenReady = githubTokenConfigured();
  try {
    const diff = await compareGreenToBlue();
    return { ok: true, tokenReady, diff };
  } catch (e) {
    return { ok: false, tokenReady, error: e instanceof Error ? e.message : "GitHub 조회 실패" };
  }
}

export async function promoteToBlue(): Promise<{ ok: true; mergeSha: string | null; count: number } | { ok: false; error: string }> {
  const { supabase, user, error } = await masterUser();
  if (!user) return { ok: false, error: error ?? "권한이 없습니다." };
  if (!githubTokenConfigured()) return { ok: false, error: "GitHub 토큰(GITHUB_TOKEN)이 Vercel 환경변수에 없어 아직 쓸 수 없습니다." };

  let diff: ReleaseDiff;
  try {
    diff = await compareGreenToBlue();
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "GitHub 조회 실패" };
  }
  const base = {
    requested_by: user.id,
    from_sha: diff.blueSha,
    to_sha: diff.greenSha,
    commits: diff.commits,
    sql_files: diff.sqlFiles,
  };
  if (diff.aheadBy === 0) {
    await supabase.from("stability_releases").insert({ ...base, status: "nothing" });
    revalidatePath("/stability");
    return { ok: true, mergeSha: null, count: 0 };
  }
  try {
    const first = diff.commits[0]?.message ?? "";
    const { mergeSha } = await mergeGreenIntoBlue(
      `release: 그린 → 블루 (앱 점검 화면에서 대표가 반영, ${diff.commits.length}건)${first ? ` — ${first.slice(0, 80)}` : ""}`
    );
    await supabase.from("stability_releases").insert({ ...base, merge_sha: mergeSha, status: "done" });
    revalidatePath("/stability");
    return { ok: true, mergeSha, count: diff.commits.length };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "머지 실패";
    await supabase.from("stability_releases").insert({ ...base, status: "failed", error: msg.slice(0, 500) });
    revalidatePath("/stability");
    return { ok: false, error: msg };
  }
}
