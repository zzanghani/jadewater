import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getStoreContext } from "@/lib/store";
import { daysSinceKST, kstDateTimeLabel } from "@/lib/date";
import BoardArchiveButton from "@/components/BoardArchiveButton";
import BoardTopTabs from "@/components/BoardTopTabs";
import Avatar from "@/components/Avatar";
import { fetchAvatarUrlById } from "@/lib/avatar";
import { flattenBoardBodyForPreview } from "@/lib/boardBody";
import { NOTICE, ALL_CATEGORIES } from "@/lib/board";
import type { BoardCategory } from "@/lib/types";

function timeAgoLabel(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return "방금 전";
  if (minutes < 60) return `${minutes}분 전`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}시간 전`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}일 전`;
  return kstDateTimeLabel(iso).split(" ")[0];
}

export default async function BoardPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; status?: string }>;
}) {
  const { category: categoryParam, status: statusParam } = await searchParams;
  // 하단 메뉴 '게시판'으로 들어오면 먼저 우리 매장 피드를 보여준다.
  if (!categoryParam && !statusParam) redirect("/board/feed");
  const showDone = statusParam === "done";

  const supabase = await createClient();
  const { stores } = await getStoreContext(supabase);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: profile } = user
    ? await supabase.from("profiles").select("department, role").eq("id", user.id).single()
    : { data: null };
  const isMaster = stores.length > 1 && !profile?.department;
  // 직원(staff) 계정은 공지사항만 볼 수 있다 — 다른 카테고리를 주소로
  // 직접 넣어도 공지사항으로 되돌린다(실제 차단은 RLS가 한다).
  const isEmployee = !profile?.department && !isMaster && profile?.role === "staff";
  const category: BoardCategory =
    !isEmployee && ALL_CATEGORIES.includes(categoryParam as BoardCategory)
      ? (categoryParam as BoardCategory)
      : NOTICE;
  const isWorkSection = category !== NOTICE;

  let query = supabase.from("board_posts").select("*").eq("category", category);
  query = showDone
    ? query.not("completed_at", "is", null).order("completed_at", { ascending: false })
    : query.is("completed_at", null).order("created_at", { ascending: false });
  const { data: posts } = await query.limit(50);

  const rows = posts ?? [];
  const postIds = rows.map((p) => p.id);

  const [{ data: followerRows }, { data: comments }] = await Promise.all([
    postIds.length > 0
      ? supabase.from("board_post_followers").select("post_id, user_id").in("post_id", postIds)
      : Promise.resolve({ data: [] as { post_id: string; user_id: string }[] }),
    postIds.length > 0
      ? supabase.from("board_comments").select("post_id").in("post_id", postIds)
      : Promise.resolve({ data: [] as { post_id: string }[] }),
  ]);

  const authorIds = [
    ...new Set([
      ...rows.map((p) => p.created_by),
      ...(followerRows ?? []).map((f) => f.user_id),
    ]),
  ];

  const [{ data: profiles }, avatarById] = await Promise.all([
    authorIds.length > 0
      ? supabase.from("profiles").select("id, name").in("id", authorIds)
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    fetchAvatarUrlById(supabase, authorIds),
  ]);

  const nameById = new Map((profiles ?? []).map((p) => [p.id, p.name]));
  const commentCountByPost = new Map<string, number>();
  for (const c of comments ?? []) {
    commentCountByPost.set(c.post_id, (commentCountByPost.get(c.post_id) ?? 0) + 1);
  }
  const followerNamesByPost = new Map<string, string[]>();
  for (const f of followerRows ?? []) {
    const list = followerNamesByPost.get(f.post_id) ?? [];
    list.push(nameById.get(f.user_id) ?? "알 수 없음");
    followerNamesByPost.set(f.post_id, list);
  }

  const statusSuffix = showDone ? "&status=done" : "";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold">게시판</h1>
        {!isEmployee && (
          <Link
            href={`/board/new?category=${encodeURIComponent(category)}`}
            className="rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white shadow-md shadow-brand/30"
          >
            글쓰기
          </Link>
        )}
      </div>

      <BoardTopTabs active={isWorkSection ? "work" : "notice"} statusSuffix={statusSuffix} employee={isEmployee} />

      {!isEmployee && (
        <div className="grid grid-cols-5 gap-1 rounded-2xl bg-card p-1.5">
          {ALL_CATEGORIES.map((c) => (
            <Link
              key={c}
              href={`/board?category=${encodeURIComponent(c)}${statusSuffix}`}
              className={`whitespace-nowrap rounded-xl py-2 text-center text-[11px] font-semibold transition-colors ${
                category === c ? "bg-foreground text-white shadow-sm" : "text-muted"
              }`}
            >
              {c === NOTICE ? "공지" : c}
            </Link>
          ))}
        </div>
      )}

      <Link
        href={
          showDone
            ? `/board?category=${encodeURIComponent(category)}`
            : `/board?category=${encodeURIComponent(category)}&status=done`
        }
        className="self-end text-xs font-medium text-muted underline-offset-2 hover:underline"
      >
        {showDone ? "진행중인 글 보기" : "완료된 글 보기"}
      </Link>

      {rows.length === 0 ? (
        <p className="text-sm text-muted">
          {showDone ? "완료된 글이 없습니다." : "아직 등록된 글이 없습니다."}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((post) => {
            const followerCount = followerNamesByPost.get(post.id)?.length ?? 0;
            const days = daysSinceKST(post.created_at);
            const isUrgent = !showDone && followerCount > 0 && days >= 3;
            return (
            <li key={post.id} className="relative flex items-stretch gap-2">
              <Link
                href={`/board/${post.id}`}
                className="flex min-w-0 flex-1 flex-col gap-1 rounded-2xl border border-border bg-card p-4"
              >
                {isUrgent && (
                  <span className="absolute right-3 top-3 rounded-full bg-red-50 px-2 py-1 text-[10px] font-bold text-red-600">
                    🚨 긴급
                  </span>
                )}
                <p className="truncate break-all text-sm font-semibold">{post.title}</p>
                <p className="line-clamp-2 break-all text-xs text-muted">
                  {flattenBoardBodyForPreview(post.body)}
                </p>
                <div className="mt-1 flex items-center gap-2 text-[11px] text-muted">
                  <Avatar
                    name={nameById.get(post.created_by) ?? "?"}
                    avatarUrl={avatarById.get(post.created_by)}
                    size={16}
                  />
                  <span>{nameById.get(post.created_by) ?? "알 수 없음"}</span>
                  <span>·</span>
                  <span>{timeAgoLabel(post.created_at)}</span>
                  {(commentCountByPost.get(post.id) ?? 0) > 0 && (
                    <>
                      <span>·</span>
                      <span>댓글 {commentCountByPost.get(post.id)}</span>
                    </>
                  )}
                  {followerCount > 0 && (
                    <>
                      <span>·</span>
                      <span>Follower {followerNamesByPost.get(post.id)!.join(", ")}</span>
                    </>
                  )}
                  {!showDone && followerCount > 0 && days >= 1 && (
                    <>
                      <span>·</span>
                      <span className={`font-semibold ${isUrgent ? "text-red-600" : "text-amber-600"}`}>
                        D+{days}
                      </span>
                    </>
                  )}
                </div>
              </Link>
              {showDone && isMaster && (
                <div className="flex items-center">
                  <BoardArchiveButton postId={post.id} />
                </div>
              )}
            </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
