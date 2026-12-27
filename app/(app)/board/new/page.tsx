import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getStoreContext } from "@/lib/store";
import BoardPostForm from "@/components/BoardPostForm";
import { NOTICE } from "@/lib/board";
import type { BoardCategory } from "@/lib/types";

export default async function NewBoardPostPage() {
  const supabase = await createClient();
  const [{ data: profiles }, { stores }, { data: { user } }] = await Promise.all([
    supabase.from("profiles").select("id, name"),
    getStoreContext(supabase),
    supabase.auth.getUser(),
  ]);

  const { data: profile } = user
    ? await supabase.from("profiles").select("department").eq("id", user.id).single()
    : { data: null };
  const isMaster = stores.length > 1 && !profile?.department;

  // 게시판에는 공지사항만 남겼다 — 공지는 본사(마스터)만 쓴다.
  if (!isMaster) redirect(`/board?category=${encodeURIComponent(NOTICE)}`);
  const defaultCategory: BoardCategory = NOTICE;

  return (
    <div className="flex flex-col gap-4">
      <Link
        href={`/board?category=${encodeURIComponent(defaultCategory)}`}
        className="flex items-center gap-1 text-sm font-medium text-muted"
      >
        <span aria-hidden>←</span> 목록으로
      </Link>

      <section>
        <h1 className="mb-3 text-lg font-bold">글쓰기</h1>
        <BoardPostForm profiles={profiles ?? []} defaultCategory={defaultCategory} />
      </section>
    </div>
  );
}
