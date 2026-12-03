export const maxDuration = 60;

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getStoreContext } from "@/lib/store";
import SeedingClient from "@/components/SeedingClient";

// 인스타 인플루언서 시딩 — 조건에 맞는 인플루언서를 찾아 DM 제안 → 대화·비딩 → 방문 일정 → 지점장 결정.
// 지점장(자기 매장)·본사 마스터(매장 선택).
export default async function SeedingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const [{ data: profile }, { storeId: contextStoreId, stores }] = await Promise.all([
    supabase.from("profiles").select("role, store_id, department").eq("id", user.id).maybeSingle(),
    getStoreContext(supabase),
  ]);
  const isManager = !!profile && profile.role === "owner" && !profile.department;
  if (!isManager) redirect("/");

  const visible = profile!.store_id ? stores.filter((s) => s.id === profile!.store_id) : stores;
  const storeOptions = visible.map((s) => ({ id: s.id, name: s.name }));
  const defaultStoreId = profile!.store_id ?? contextStoreId;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-lg font-bold">인플루언서 시딩</h1>
        <p className="mt-1 text-xs text-muted">조건에 맞는 인스타 인플루언서를 찾아 DM으로 제안하고, 조건·일정이 잡히면 알려드려요 · 진행 여부는 지점장이 결정</p>
      </div>
      <SeedingClient stores={storeOptions} defaultStoreId={defaultStoreId} />
    </div>
  );
}
