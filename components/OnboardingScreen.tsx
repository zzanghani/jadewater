"use client";

import { useActionState, useEffect, useState } from "react";
import { createMyBrand, joinWithInvite, peekInvite } from "@/app/actions/onboarding";
import { logout } from "@/app/actions/auth";

// 가입 직후(소속 없음) 화면 — 내 브랜드를 만들거나, 받은 초대 코드로 합류한다.
// 출시 준비 기능이라 lib/launch.ts 의 LAUNCH_PREVIEW 가 켜진 곳(그린)에서만 쓴다.

const BUSINESS_TYPES = ["음식점", "카페·디저트", "주점", "소매·판매", "미용·뷰티", "기타"];

export default function OnboardingScreen({ name }: { name: string }) {
  const [mode, setMode] = useState<"choose" | "create" | "join">("choose");
  const [createState, createAction, creating] = useActionState(createMyBrand, undefined);
  const [joinState, joinAction, joining] = useActionState(joinWithInvite, undefined);
  const [code, setCode] = useState("");
  const [peek, setPeek] = useState<{ brand_name: string; store_name: string; role: string } | null | "none">(null);

  // 서버 액션 뒤 레이아웃이 바뀐 소속을 못 읽는 경우가 있어(StorePicker 와 같은 이유)
  // 성공하면 브라우저를 통째로 새로 고친다.
  useEffect(() => {
    if (createState?.success) window.location.href = "/brand?welcome=1";
    if (joinState?.success) window.location.href = "/";
  }, [createState, joinState]);

  useEffect(() => {
    const c = code.trim();
    if (c.length !== 8) return;
    let alive = true;
    peekInvite(c).then((r) => {
      if (alive) setPeek(r ?? "none");
    });
    return () => {
      alive = false;
    };
  }, [code]);
  const shownPeek = code.trim().length === 8 ? peek : null;

  const input = "w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm outline-none focus:border-brand";
  const primary = "rounded-xl bg-brand py-3 text-sm font-semibold text-white shadow-sm shadow-brand/30 disabled:opacity-60";

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-5 px-6 py-10">
      <div className="text-center">
        <h1 className="text-xl font-bold">{name ? `${name}님, 환영합니다` : "환영합니다"}</h1>
        <p className="mt-1 text-sm text-muted">어떻게 시작할지 골라 주세요. 처음 한 번만 하면 됩니다.</p>
      </div>

      {mode === "choose" && (
        <div className="flex flex-col gap-3">
          <button type="button" onClick={() => setMode("create")} className="rounded-2xl border border-border bg-card p-4 text-left hover:border-brand">
            <p className="text-sm font-bold">내 매장 등록하기</p>
            <p className="mt-1 text-xs text-muted">사장님·운영자용. 브랜드와 첫 매장을 만들고 바로 시작합니다. 기본 기능은 무료예요.</p>
          </button>
          <button type="button" onClick={() => setMode("join")} className="rounded-2xl border border-border bg-card p-4 text-left hover:border-brand">
            <p className="text-sm font-bold">초대 코드로 들어가기</p>
            <p className="mt-1 text-xs text-muted">직원·점장용. 사장님에게 받은 8자리 코드를 입력하면 그 매장 소속이 됩니다.</p>
          </button>
        </div>
      )}

      {mode === "create" && (
        <form action={createAction} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-xs font-semibold text-muted">
            브랜드(상호) 이름
            <input name="brand_name" required minLength={2} maxLength={30} placeholder="예: 행복식당" className={input} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-muted">
            첫 매장 이름
            <input name="store_name" required maxLength={30} placeholder="예: 강남점 (매장이 하나면 본점)" className={input} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-muted">
            업종
            <select name="business_type" className={input} defaultValue={BUSINESS_TYPES[0]}>
              {BUSINESS_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <p className="text-xs text-muted">매장은 나중에 더 추가할 수 있고, 직원은 초대 코드로 부릅니다.</p>
          <button type="submit" disabled={creating || createState?.success} className={primary}>
            {creating || createState?.success ? "만드는 중..." : "등록하고 시작하기"}
          </button>
          {createState?.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{createState.error}</p>}
        </form>
      )}

      {mode === "join" && (
        <form action={joinAction} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-xs font-semibold text-muted">
            초대 코드 (8자리)
            <input
              name="code"
              required
              maxLength={8}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="예: 7F3K29QA"
              autoCapitalize="characters"
              className={`${input} text-center text-lg font-bold tracking-[0.3em]`}
            />
          </label>
          {shownPeek && shownPeek !== "none" && (
            <p className="rounded-lg bg-brand-light px-3 py-2 text-sm text-brand-dark">
              <b>{shownPeek.store_name}</b>에 {shownPeek.role === "owner" ? "점장" : "직원"}으로 들어갑니다.
            </p>
          )}
          {shownPeek === "none" && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">코드를 찾을 수 없거나 기간이 지났어요.</p>
          )}
          <button type="submit" disabled={joining || joinState?.success || shownPeek === "none"} className={primary}>
            {joining || joinState?.success ? "들어가는 중..." : "들어가기"}
          </button>
          {joinState?.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{joinState.error}</p>}
        </form>
      )}

      <div className="flex items-center justify-center gap-4 text-xs text-muted">
        {mode !== "choose" && (
          <button type="button" onClick={() => setMode("choose")} className="underline">
            뒤로
          </button>
        )}
        <form action={logout}>
          <button type="submit" className="underline">
            로그아웃
          </button>
        </form>
      </div>
    </div>
  );
}
