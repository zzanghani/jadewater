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

  // 이 매장의 일 + (다른 매장에서) 나에게 맡겨진 일.
  const scope = profile ? `store_id.eq.${storeId},assignee_id.eq.${profile.id}` : `store_id.eq.${storeId}`;
  const [{ data: open }, { data: done }, { data: people }, { data: allStores }] = await Promise.all([
    supabase.from("work_tasks").select("*").or(scope).neq("status", "done").order("created_at", { ascending: false }).limit(300),
    supabase.from("work_tasks").select("*").or(scope).eq("status", "done").order("done_at", { ascending: false }).limit(40),
    supabase.from("profiles").select("id, name, role, store_id").eq("status", "approved").order("name"),
    supabase.from("stores").select("id, name"),
  ]);

  // 담당자로 고를 수 있는 사람: 전 매장 + 본사 전원. 이 매장 사람이 맨 위, 그다음 본사, 다른 매장 순.
  const storeLabel = new Map((allStores ?? []).map((s) => [s.id, s.name.replace(/^제이드앤워터\s*/, "")]));
  const groupOf = (sid: string | null) => (sid ? storeLabel.get(sid) ?? "기타" : "본사");
  const rank = (sid: string | null) => (sid === storeId ? 0 : sid ? 2 : 1);
  const members = (people ?? [])
    .map((p) => ({ id: p.id, name: p.name, manager: p.role === "owner", group: groupOf(p.store_id), sid: p.store_id }))
    .sort((x, y) => rank(x.sid) - rank(y.sid) || x.group.localeCompare(y.group, "ko") || x.name.localeCompare(y.name, "ko"))
    .map((m) => ({ id: m.id, name: m.name, manager: m.manager, group: m.group }));
  if (profile && !members.some((m) => m.id === profile.id)) members.unshift({ id: profile.id, name: profile.name, manager: true, group: "본사" });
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
        <WorkTasksClient storeId={storeId} storeName={storeName} me={{ id: profile.id, staff: isEmployee }} open={open ?? []} done={done ?? []} members={members} names={names} storeNames={Object.fromEntries(storeLabel)} today={kstDateString()} />
      )}
    </div>
  );
}
