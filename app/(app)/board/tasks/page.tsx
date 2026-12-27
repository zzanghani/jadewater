import { createClient } from "@/lib/supabase/server";
import { getStoreContext } from "@/lib/store";
import { kstDateString } from "@/lib/date";
import BoardTopTabs from "@/components/BoardTopTabs";
import WorkTasksClient from "@/components/WorkTasksClient";

// 업무(할 일) — 카톡으로 흘러가는 업무를 한 줄 + 담당자 + 기한으로 남기는 칸.
export default async function WorkTasksPage() {
  const supabase = await createClient();
  const { storeId, storeName, stores } = await getStoreContext(supabase);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: profile } = user ? await supabase.from("profiles").select("id, name, role, store_id, department").eq("id", user.id).single() : { data: null };
  const isMaster = stores.length > 1 && !profile?.department;
  const isEmployee = !profile?.department && !isMaster && profile?.role === "staff";

  const [{ data: open }, { data: done }, { data: people }] = await Promise.all([
    supabase.from("work_tasks").select("*").eq("store_id", storeId).neq("status", "done").order("created_at", { ascending: false }).limit(300),
    supabase.from("work_tasks").select("*").eq("store_id", storeId).eq("status", "done").order("done_at", { ascending: false }).limit(40),
    supabase.from("profiles").select("id, name, role").eq("store_id", storeId).eq("status", "approved").order("name"),
  ]);

  // 담당자로 고를 수 있는 사람: 이 매장 사람들 + 나(본사 계정이 스스로 맡는 경우).
  const members = (people ?? []).map((p) => ({ id: p.id, name: p.name, manager: p.role === "owner" }));
  if (profile && !members.some((m) => m.id === profile.id)) members.push({ id: profile.id, name: profile.name, manager: true });
  // 이미 떠난 사람이 올렸거나 맡았던 업무의 이름도 보이게 한다.
  const known = new Set(members.map((m) => m.id));
  const extraIds = [...new Set([...(open ?? []), ...(done ?? [])].flatMap((t) => [t.created_by, t.assignee_id, t.done_by]).filter((x): x is string => !!x && !known.has(x)))];
  const { data: extra } = extraIds.length > 0 ? await supabase.from("profiles").select("id, name").in("id", extraIds) : { data: [] as { id: string; name: string }[] };
  const names: Record<string, string> = {};
  for (const m of members) names[m.id] = m.name;
  for (const p of extra ?? []) names[p.id] = p.name;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-lg font-bold">게시판</h1>
      <BoardTopTabs active="tasks" employee={isEmployee} />
      {!profile || !storeId ? (
        <p className="text-sm text-muted">매장을 찾지 못했어요.</p>
      ) : (
        <WorkTasksClient storeId={storeId} storeName={storeName} me={{ id: profile.id, staff: isEmployee }} open={open ?? []} done={done ?? []} members={members} names={names} today={kstDateString()} />
      )}
    </div>
  );
}
