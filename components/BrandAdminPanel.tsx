"use client";

import { useActionState, useState, useTransition } from "react";
import {
  addBrandStore,
  createBrandInvite,
  removeBrandMember,
  revokeBrandInvite,
  switchMyStore,
} from "@/app/actions/onboarding";

type StoreRow = { id: string; name: string; is_current: boolean; member_count: number };
type MemberRow = { id: string; name: string; email: string; role: string; store_id: string; store_name: string; is_brand_admin: boolean };
type InviteRow = { code: string; store_id: string; role: string; expires_at: string; used_count: number };

function fmtDate(iso: string) {
  return new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric" }).format(new Date(iso));
}

export default function BrandAdminPanel({
  myId,
  stores,
  members,
  invites,
}: {
  myId: string;
  stores: StoreRow[];
  members: MemberRow[];
  invites: InviteRow[];
}) {
  const [addState, addAction, adding] = useActionState(addBrandStore, undefined);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const run = (fn: () => Promise<{ error?: string } | undefined>, after?: () => void) => {
    setError(null);
    startTransition(async () => {
      const res = await fn();
      if (res?.error) setError(res.error);
      else after?.();
    });
  };

  const copy = (code: string, storeName: string) => {
    const text = `[${storeName}] 앱 초대\n1) ${window.location.origin}/signup 에서 가입\n2) 초대 코드 입력: ${code}`;
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(code);
      setTimeout(() => setCopied(null), 2000);
    });
  };

  const card = "rounded-2xl border border-border bg-card p-4";
  const small = "rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold disabled:opacity-50";

  return (
    <div className="flex flex-col gap-4">
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}

      <section className={card}>
        <h2 className="text-sm font-bold">매장 {stores.length}곳</h2>
        <ul className="mt-3 flex flex-col gap-3">
          {stores.map((s) => {
            const storeInvites = invites.filter((i) => i.store_id === s.id);
            return (
              <li key={s.id} className="rounded-xl border border-border p-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold">
                      {s.name}
                      {s.is_current && <span className="ml-2 rounded-full bg-brand-light px-2 py-0.5 text-[11px] text-brand-dark">지금 보는 매장</span>}
                    </p>
                    <p className="text-xs text-muted">구성원 {s.member_count}명</p>
                  </div>
                  {!s.is_current && (
                    <button type="button" disabled={pending} className={small} onClick={() => run(() => switchMyStore(s.id), () => (window.location.href = "/"))}>
                      이 매장 보기
                    </button>
                  )}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" disabled={pending} className={small} onClick={() => run(() => createBrandInvite(s.id, "staff"))}>
                    직원 초대 코드 만들기
                  </button>
                  <button type="button" disabled={pending} className={small} onClick={() => run(() => createBrandInvite(s.id, "owner"))}>
                    점장 초대 코드 만들기
                  </button>
                </div>
                {storeInvites.length > 0 && (
                  <ul className="mt-3 flex flex-col gap-2">
                    {storeInvites.map((i) => (
                      <li key={i.code} className="flex items-center justify-between gap-2 rounded-lg bg-background px-3 py-2">
                        <div>
                          <p className="font-mono text-base font-bold tracking-widest">{i.code}</p>
                          <p className="text-[11px] text-muted">
                            {i.role === "owner" ? "점장용" : "직원용"} · {fmtDate(i.expires_at)}까지 · {i.used_count}명 사용
                          </p>
                        </div>
                        <div className="flex gap-1.5">
                          <button type="button" className={small} onClick={() => copy(i.code, s.name)}>
                            {copied === i.code ? "복사됨" : "안내문 복사"}
                          </button>
                          <button type="button" disabled={pending} className={`${small} text-red-600`} onClick={() => run(() => revokeBrandInvite(i.code))}>
                            끄기
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>

        <form action={addAction} className="mt-4 flex gap-2">
          <input
            name="store_name"
            required
            maxLength={30}
            placeholder="새 매장 이름 (예: 홍대점)"
            className="min-w-0 flex-1 rounded-xl border border-border bg-card px-3 py-2 text-sm outline-none focus:border-brand"
          />
          <button type="submit" disabled={adding} className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
            {adding ? "추가 중" : "매장 추가"}
          </button>
        </form>
        {addState?.error && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{addState.error}</p>}
      </section>

      <section className={card}>
        <h2 className="text-sm font-bold">구성원 {members.length}명</h2>
        <ul className="mt-3 flex flex-col divide-y divide-border">
          {members.map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-2 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">
                  {m.name}
                  <span className="ml-2 text-xs font-normal text-muted">
                    {m.is_brand_admin ? "관리자" : m.role === "owner" ? "점장" : "직원"} · {m.store_name}
                  </span>
                </p>
                <p className="truncate text-xs text-muted">{m.email}</p>
              </div>
              {!m.is_brand_admin && m.id !== myId && (
                <button
                  type="button"
                  disabled={pending}
                  className={`${small} shrink-0 text-red-600`}
                  onClick={() => {
                    if (window.confirm(`${m.name}님을 매장에서 내보낼까요? 이 사람이 남긴 기록은 그대로 남습니다.`)) run(() => removeBrandMember(m.id));
                  }}
                >
                  내보내기
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
