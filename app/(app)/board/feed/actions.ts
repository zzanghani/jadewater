"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { sendPush } from "@/lib/webpush";
import type { StoreFeedKind } from "@/lib/types";

type Result = { ok: true } | { ok: false; error: string };

export async function createFeedPost(input: { storeId: string; kind: StoreFeedKind; body: string; targetId?: string | null }): Promise<Result> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "로그인이 필요해요." };
  const { data: me } = await supabase.from("profiles").select("id, name, status").eq("id", user.id).single();
  if (!me || me.status !== "approved") return { ok: false, error: "로그인이 필요해요." };
  const body = input.body.trim();
  if (!body) return { ok: false, error: "한 줄 적어 주세요." };
  if (body.length > 500) return { ok: false, error: "500자 안으로 줄여 주세요." };
  const kind: StoreFeedKind = input.kind === "praise" ? "praise" : "handover";
  const target = kind === "praise" ? input.targetId || null : null;
  if (kind === "praise" && !target) return { ok: false, error: "누구를 칭찬할지 골라 주세요." };
  if (target === me.id) return { ok: false, error: "칭찬은 동료에게 보내 주세요." };
  const { error } = await supabase.from("store_feed").insert({ store_id: input.storeId, kind, author_id: me.id, target_id: target, body });
  if (error) return { ok: false, error: error.message };

  // 칭찬받은 사람에게 알림 — 실패해도 글은 이미 올라갔다.
  if (target) {
    try {
      const { data: subs } = await supabase.rpc("get_push_subscriptions_for_user", { p_user_id: target });
      const expired: string[] = [];
      await Promise.all(
        (subs ?? []).map(async (s) => {
          const r = await sendPush({ endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth }, { title: `${me.name} 님이 칭찬을 보냈어요 🙌`, body, url: "/board/feed" });
          if (r.expired) expired.push(s.id);
        })
      );
      if (expired.length > 0) await supabase.from("push_subscriptions").delete().in("id", expired);
    } catch (err) {
      console.error("[store_feed] 알림 발송 중 오류", err);
    }
  }
  revalidatePath("/board/feed");
  return { ok: true };
}

export async function toggleFeedLike(postId: string, on: boolean): Promise<Result> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "로그인이 필요해요." };
  const { error } = on
    ? await supabase.from("store_feed_likes").upsert({ post_id: postId, user_id: user.id }, { onConflict: "post_id,user_id", ignoreDuplicates: true })
    : await supabase.from("store_feed_likes").delete().eq("post_id", postId).eq("user_id", user.id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/board/feed");
  return { ok: true };
}

export async function deleteFeedPost(postId: string): Promise<Result> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("store_feed").delete().eq("id", postId).select("id");
  if (error) return { ok: false, error: error.message };
  if (!data?.length) return { ok: false, error: "쓴 사람이나 지점장만 지울 수 있어요." };
  revalidatePath("/board/feed");
  return { ok: true };
}
