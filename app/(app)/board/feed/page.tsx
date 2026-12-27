import { createClient } from "@/lib/supabase/server";
import { getStoreContext } from "@/lib/store";
import { kstDateString } from "@/lib/date";
import { fetchAvatarUrlById } from "@/lib/avatar";
import BoardTopTabs from "@/components/BoardTopTabs";
import StoreFeedClient from "@/components/StoreFeedClient";

// 우리 매장 — 칭찬 카드와 오늘의 한마디가 한 줄기로 흐르는 피드.
export default async function StoreFeedPage() {
  const supabase = await createClient();
  const { storeId, storeName, stores } = await getStoreContext(supabase);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: profile } = user ? await supabase.from("profiles").select("id, name, role, store_id, department").eq("id", user.id).single() : { data: null };
  const isMaster = stores.length > 1 && !profile?.department;
  const isEmployee = !profile?.department && !isMaster && profile?.role === "staff";
  // '출근했다면 먼저 확인'에 모을 범위 — 어제·오늘 남긴 메모
  const since = new Date(`${kstDateString(1)}T00:00:00+09:00`).toISOString();
  const monthStart = `${kstDateString().slice(0, 7)}-01T00:00:00+09:00`;

  const [{ data: mine }, { data: praise }, { data: people }, { data: monthPraise }] = await Promise.all([
    // 우리 매장 글(칭찬 + 오늘의 한마디)
    supabase.from("store_feed").select("*").eq("store_id", storeId).order("created_at", { ascending: false }).limit(60),
    // 다른 매장의 칭찬 — 칭찬은 전 매장이 함께 본다
    supabase.from("store_feed").select("*").eq("kind", "praise").neq("store_id", storeId).order("created_at", { ascending: false }).limit(30),
    supabase.from("profiles").select("id, name").eq("store_id", storeId).eq("status", "approved").order("name"),
    supabase.from("store_feed").select("target_id").eq("store_id", storeId).eq("kind", "praise").gte("created_at", monthStart).limit(1000),
  ]);

  const posts = [...(mine ?? []), ...(praise ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 80);
  const postIds = posts.map((p) => p.id);
  const { data: likes } = postIds.length > 0 ? await supabase.from("store_feed_likes").select("post_id, user_id").in("post_id", postIds) : { data: [] as { post_id: string; user_id: string }[] };

  const ids = [...new Set([...posts.flatMap((p) => [p.author_id, p.target_id]), ...(monthPraise ?? []).map((p) => p.target_id), ...(people ?? []).map((p) => p.id)].filter((x): x is string => !!x))];
  const [{ data: profiles }, avatarById] = await Promise.all([
    ids.length > 0 ? supabase.from("profiles").select("id, name").in("id", ids) : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    fetchAvatarUrlById(supabase, ids),
  ]);
  const who: Record<string, { name: string; avatar: string | null }> = {};
  for (const p of profiles ?? []) who[p.id] = { name: p.name, avatar: avatarById.get(p.id) ?? null };

  // 이달의 칭찬 — 이번 달 우리 매장에서 칭찬을 많이 받은 사람
  const count = new Map<string, number>();
  for (const p of monthPraise ?? []) if (p.target_id) count.set(p.target_id, (count.get(p.target_id) ?? 0) + 1);
  const top = [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, n]) => ({ id, n }));

  const likeBy = new Map<string, string[]>();
  for (const l of likes ?? []) likeBy.set(l.post_id, [...(likeBy.get(l.post_id) ?? []), l.user_id]);
  const storeNames: Record<string, string> = {};
  for (const s of stores) storeNames[s.id] = s.name;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-lg font-bold">게시판</h1>
      <BoardTopTabs active="feed" employee={isEmployee} />
      {!profile || !storeId ? (
        <p className="text-sm text-muted">매장을 찾지 못했어요.</p>
      ) : (
        <StoreFeedClient
          storeId={storeId}
          storeName={storeName}
          me={{ id: profile.id, manager: !isEmployee }}
          posts={posts.map((p) => ({ ...p, likes: (likeBy.get(p.id) ?? []).length, liked: (likeBy.get(p.id) ?? []).includes(profile.id) }))}
          members={(people ?? []).filter((p) => p.id !== profile.id)}
          who={who}
          top={top}
          storeNames={storeNames}
          month={Number(kstDateString().slice(5, 7))}
          since={since}
        />
      )}
    </div>
  );
}
