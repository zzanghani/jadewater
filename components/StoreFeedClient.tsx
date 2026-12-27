"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Avatar from "@/components/Avatar";
import { createFeedPost, deleteFeedPost, toggleFeedLike } from "@/app/(app)/board/feed/actions";
import type { StoreFeedKind, StoreFeedPost } from "@/lib/types";

type Post = StoreFeedPost & { likes: number; liked: boolean };
type Who = Record<string, { name: string; avatar: string | null }>;
type Filter = "all" | StoreFeedKind;

function ago(iso: string): string {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "방금";
  if (m < 60) return `${m}분 전`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}시간 전`;
  const d = Math.floor(h / 24);
  return d < 30 ? `${d}일 전` : `${Math.floor(d / 30)}달 전`;
}

const PRAISE_HINTS = ["오늘 마감 혼자 다 해줘서 고마워요", "손님 응대가 정말 좋았어요", "바쁜 시간에 먼저 도와줘서 든든했어요"];
const HANDOVER_HINTS = ["3번 테이블 단골 생일이라 디저트 서비스 나갔어요", "제빙기 소리가 이상해요, 한번 봐 주세요", "우유 2팩 남았어요, 오전에 발주 필요"];

export default function StoreFeedClient({ storeId, storeName, me, posts, members, who, top, storeNames, month, since }: { storeId: string; storeName: string; me: { id: string; manager: boolean }; posts: Post[]; members: { id: string; name: string }[]; who: Who; top: { id: string; n: number }[]; storeNames: Record<string, string>; month: number; since: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [kind, setKind] = useState<StoreFeedKind>("praise");
  const [target, setTarget] = useState("");
  const [body, setBody] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [error, setError] = useState<string | null>(null);

  const run = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>, after?: () => void) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) return setError(r.error);
      after?.();
      router.refresh();
    });
  const nm = (id: string | null) => (id ? (who[id]?.name ?? "알 수 없음") : "알 수 없음");
  const shown = posts.filter((p) => filter === "all" || p.kind === filter);
  // 오늘의 한마디 — 최근 하루 안에 남긴 메모는 맨 위에 따로 모아 보여준다.
  const fresh = posts.filter((p) => p.kind === "handover" && p.store_id === storeId && p.created_at >= since).slice(0, 3);
  const hints = kind === "praise" ? PRAISE_HINTS : HANDOVER_HINTS;
  const medals = ["🥇", "🥈", "🥉"];

  return (
    <div className="flex flex-col gap-4">
      {/* 이달의 칭찬 */}
      {top.length > 0 && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-3">
          <div className="text-xs font-semibold text-amber-900">{month}월 칭찬을 많이 받은 사람 · {storeName}</div>
          <div className="mt-2 flex gap-2">
            {top.map((t, i) => (
              <div key={t.id} className="flex min-w-0 flex-1 items-center gap-2 rounded-xl bg-white/70 px-2.5 py-2">
                <span className="text-base">{medals[i]}</span>
                <Avatar name={nm(t.id)} avatarUrl={who[t.id]?.avatar} size={28} />
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold">{nm(t.id)}</div>
                  <div className="text-[10px] text-amber-800">칭찬 {t.n}번</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 쓰기 */}
      <form
        className="rounded-2xl border border-border bg-card p-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!body.trim()) return;
          run(() => createFeedPost({ storeId, kind, body, targetId: kind === "praise" ? target : null }), () => {
            setBody("");
            setTarget("");
          });
        }}
      >
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted/30 p-1 text-xs">
          <button type="button" onClick={() => setKind("praise")} className={`rounded-lg py-2 font-semibold ${kind === "praise" ? "bg-amber-400 text-amber-950 shadow-sm" : "text-muted"}`}>
            🙌 칭찬 보내기
          </button>
          <button type="button" onClick={() => setKind("handover")} className={`rounded-lg py-2 font-semibold ${kind === "handover" ? "bg-teal-500 text-white shadow-sm" : "text-muted"}`}>
            📝 오늘의 한마디
          </button>
        </div>
        <p className="mt-2 text-[11px] text-muted">{kind === "praise" ? "동료에게 한 줄 칭찬을 보내요. 받은 사람에게 알림이 가고, 전 매장이 함께 봅니다." : "다음 근무자에게 남기는 메모예요. 우리 매장 사람만 봅니다."}</p>
        {kind === "praise" && (
          <select value={target} onChange={(e) => setTarget(e.target.value)} aria-label="칭찬할 사람" className="mt-2 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm">
            <option value="">누구를 칭찬할까요?</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        )}
        <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={2} maxLength={500} placeholder={`예: ${hints[0]}`} className="mt-2 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
        <div className="mt-1 flex flex-wrap gap-1">
          {hints.map((h) => (
            <button key={h} type="button" onClick={() => setBody(h)} className="rounded-full bg-muted/30 px-2.5 py-1 text-[10px] text-muted">
              {h}
            </button>
          ))}
        </div>
        {error && <p className="mt-2 text-[11px] text-red-600">{error}</p>}
        <div className="mt-2 flex justify-end">
          <button type="submit" disabled={pending || !body.trim() || (kind === "praise" && !target)} className={`h-9 rounded-xl px-4 text-xs font-semibold text-white disabled:opacity-40 ${kind === "praise" ? "bg-amber-500" : "bg-teal-600"}`}>
            {kind === "praise" ? "칭찬 보내기" : "남기기"}
          </button>
        </div>
      </form>

      {/* 오늘의 한마디 — 출근해서 먼저 볼 것 */}
      {fresh.length > 0 && filter !== "praise" && (
        <section className="rounded-2xl border border-teal-200 bg-teal-50 p-3">
          <div className="text-xs font-semibold text-teal-900">출근했다면 먼저 확인 · 어제·오늘</div>
          <ul className="mt-1.5 flex flex-col gap-1.5">
            {fresh.map((p) => (
              <li key={p.id} className="rounded-xl bg-white/70 px-2.5 py-2 text-xs">
                <span className="font-semibold">{nm(p.author_id)}</span> <span className="text-[10px] text-muted">{ago(p.created_at)}</span>
                <div className="mt-0.5 whitespace-pre-wrap leading-relaxed">{p.body}</div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted/30 p-1 text-xs">
        {([["all", "전체"], ["praise", "🙌 칭찬"], ["handover", "📝 한마디"]] as [Filter, string][]).map(([k, label]) => (
          <button key={k} type="button" onClick={() => setFilter(k)} className={`rounded-lg py-2 font-medium ${filter === k ? "bg-card text-foreground shadow-sm" : "text-muted"}`}>
            {label}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border py-10 text-center text-sm text-muted">아직 올라온 글이 없어요. 첫 칭찬을 보내 보세요 🙌</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {shown.map((p) => {
            const praise = p.kind === "praise";
            const other = p.store_id !== storeId;
            const canDelete = p.author_id === me.id || (me.manager && !other);
            return (
              <li key={p.id} className={`rounded-2xl border bg-card p-3 border-l-4 ${praise ? "border-amber-200 border-l-amber-400" : "border-teal-200 border-l-teal-500"}`}>
                <div className="flex items-center gap-2">
                  <Avatar name={nm(p.author_id)} avatarUrl={who[p.author_id]?.avatar} size={30} />
                  <div className="min-w-0 flex-1 text-xs">
                    {praise ? (
                      <div className="flex flex-wrap items-center gap-1">
                        <b>{nm(p.author_id)}</b>
                        <span className="text-muted">→</span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 font-bold text-amber-900">
                          🙌 {nm(p.target_id)}
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1">
                        <b>{nm(p.author_id)}</b>
                        <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-semibold text-teal-900">📝 오늘의 한마디</span>
                      </div>
                    )}
                    <div className="mt-0.5 text-[10px] text-muted">
                      {ago(p.created_at)}
                      {other && ` · ${storeNames[p.store_id] ?? "다른 매장"}`}
                    </div>
                  </div>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{p.body}</p>
                <div className="mt-2 flex items-center gap-3 text-xs">
                  <button type="button" disabled={pending} onClick={() => run(() => toggleFeedLike(p.id, !p.liked))} className={`flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold ${p.liked ? "bg-rose-100 text-rose-700" : "bg-muted/30 text-muted"}`}>
                    {p.liked ? "♥" : "♡"} {p.likes > 0 ? p.likes : "공감"}
                  </button>
                  {canDelete && (
                    <button type="button" disabled={pending} onClick={() => window.confirm("이 글을 지울까요?") && run(() => deleteFeedPost(p.id))} className="ml-auto text-[11px] text-muted">
                      지우기
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
