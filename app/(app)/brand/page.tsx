import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { LAUNCH_PREVIEW } from "@/lib/launch";
import BrandAdminPanel from "@/components/BrandAdminPanel";

// 매장·직원 관리 — 셀프 온보딩으로 브랜드를 만든 계정(브랜드 관리자) 전용.
// 매장 추가, 보는 매장 바꾸기, 초대 코드 발급, 직원 내보내기.
// 출시 준비 기능이라 그린에서만 열린다(lib/launch.ts).
export default async function BrandPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  if (!LAUNCH_PREVIEW) redirect("/");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: stores, error }, { data: members }, { data: invites }] = await Promise.all([
    supabase.rpc("list_my_brand_stores"),
    supabase.rpc("list_my_brand_members"),
    supabase
      .from("brand_invites")
      .select("code, store_id, role, expires_at, used_count, revoked_at, created_at")
      .is("revoked_at", null)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false }),
  ]);
  if (error || !stores || stores.length === 0) redirect("/");

  const { welcome } = await searchParams;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-lg font-bold">매장·직원 관리</h1>
        <p className="mt-1 text-sm text-muted">
          매장을 추가하고, 초대 코드로 직원과 점장을 부릅니다. 코드를 받은 사람은 가입한 뒤 코드를 넣으면 바로 그 매장
          소속이 돼요.
        </p>
      </div>
      {welcome && (
        <div className="rounded-2xl border border-brand-light bg-brand-light px-4 py-3 text-sm text-brand-dark">
          등록이 끝났어요. 아래에서 초대 코드를 만들어 직원에게 보내 보세요.
        </div>
      )}
      <BrandAdminPanel myId={user.id} stores={stores} members={members ?? []} invites={invites ?? []} />
    </div>
  );
}
