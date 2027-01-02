"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { LAUNCH_PREVIEW } from "@/lib/launch";

// 셀프 온보딩·브랜드 관리 서버 액션. 실제 권한 검사와 변경은 전부 DB RPC
// (supabase/migration_self_onboarding.sql)가 한다 — 여기는 입력 정리와 오류 문구만.

export type OnboardingState = { error?: string; success?: boolean; code?: string } | undefined;

const MESSAGES: Record<string, string> = {
  NOT_SIGNED_IN: "로그인이 필요합니다.",
  NOT_ELIGIBLE: "이미 소속이 있는 계정이에요. 새로고침해 주세요.",
  BAD_BRAND_NAME: "브랜드 이름은 2~30자로 입력해 주세요.",
  BAD_STORE_NAME: "매장 이름은 1~30자로 입력해 주세요.",
  BRAND_NAME_TAKEN: "이미 사용 중인 브랜드 이름이에요. 다른 이름을 입력해 주세요.",
  STORE_NAME_TAKEN: "이미 사용 중인 매장 이름이에요. 다른 이름을 입력해 주세요.",
  STORE_LIMIT: "매장은 브랜드당 30개까지 만들 수 있어요.",
  NOT_BRAND_ADMIN: "브랜드 관리자만 할 수 있어요.",
  INVITE_INVALID: "초대 코드가 올바르지 않거나 기간이 지났어요. 관리자에게 새 코드를 받아 주세요.",
  NOT_ALLOWED: "처리할 수 없는 계정이에요.",
  BAD_ROLE: "역할을 다시 선택해 주세요.",
};

function messageFor(raw: string | undefined): string {
  const key = Object.keys(MESSAGES).find((k) => raw?.includes(k));
  if (!key) console.error("[onboarding]", raw);
  return key ? MESSAGES[key] : "처리 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.";
}

const OFF = { error: "아직 준비 중인 기능이에요." } as const;

export async function createMyBrand(_prev: OnboardingState, formData: FormData): Promise<OnboardingState> {
  if (!LAUNCH_PREVIEW) return OFF;
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_my_brand", {
    p_brand_name: String(formData.get("brand_name") ?? ""),
    p_store_name: String(formData.get("store_name") ?? ""),
    p_business_type: String(formData.get("business_type") ?? ""),
  });
  if (error) return { error: messageFor(error.message) };
  return { success: true };
}

export async function joinWithInvite(_prev: OnboardingState, formData: FormData): Promise<OnboardingState> {
  if (!LAUNCH_PREVIEW) return OFF;
  const supabase = await createClient();
  const { error } = await supabase.rpc("join_brand_with_invite", { p_code: String(formData.get("code") ?? "") });
  if (error) return { error: messageFor(error.message) };
  return { success: true };
}

export async function peekInvite(code: string) {
  if (!LAUNCH_PREVIEW) return null;
  const supabase = await createClient();
  const { data } = await supabase.rpc("peek_brand_invite", { p_code: code });
  return data?.[0] ?? null;
}

export async function addBrandStore(_prev: OnboardingState, formData: FormData): Promise<OnboardingState> {
  if (!LAUNCH_PREVIEW) return OFF;
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_brand_store", { p_store_name: String(formData.get("store_name") ?? "") });
  if (error) return { error: messageFor(error.message) };
  revalidatePath("/brand");
  return { success: true };
}

export async function createBrandInvite(storeId: string, role: "staff" | "owner"): Promise<OnboardingState> {
  if (!LAUNCH_PREVIEW) return OFF;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_brand_invite", { p_store_id: storeId, p_role: role });
  if (error) return { error: messageFor(error.message) };
  revalidatePath("/brand");
  return { success: true, code: data ?? undefined };
}

export async function revokeBrandInvite(code: string): Promise<OnboardingState> {
  if (!LAUNCH_PREVIEW) return OFF;
  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_brand_invite", { p_code: code });
  if (error) return { error: messageFor(error.message) };
  revalidatePath("/brand");
  return { success: true };
}

export async function switchMyStore(storeId: string): Promise<OnboardingState> {
  if (!LAUNCH_PREVIEW) return OFF;
  const supabase = await createClient();
  const { error } = await supabase.rpc("switch_my_store", { p_store_id: storeId });
  if (error) return { error: messageFor(error.message) };
  revalidatePath("/", "layout");
  return { success: true };
}

export async function removeBrandMember(userId: string): Promise<OnboardingState> {
  if (!LAUNCH_PREVIEW) return OFF;
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_brand_member", { p_user_id: userId });
  if (error) return { error: messageFor(error.message) };
  revalidatePath("/brand");
  return { success: true };
}
