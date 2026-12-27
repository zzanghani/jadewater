import Link from "next/link";
import { NOTICE } from "@/lib/board";

export default function BoardTopTabs({
  active,
  statusSuffix = "",
  employee = false,
}: {
  active: "feed" | "tasks" | "notice" | "work" | "weekly";
  statusSuffix?: string;
  /** 직원·파트타이머 계정 — 우리 매장·할 일·공지사항만 보인다. */
  employee?: boolean;
}) {
  const board = active === "notice" || active === "work" ? "board" : active;
  const all = [
    { key: "feed", label: "우리 매장", href: "/board/feed" },
    { key: "tasks", label: "할 일", href: "/board/tasks" },
    { key: "board", label: employee ? "공지사항" : "공지·업무", href: `/board?category=${encodeURIComponent(NOTICE)}${statusSuffix}` },
    { key: "weekly", label: "주간보고", href: "/weekly-report" },
  ] as const;
  const tabs = employee ? all.filter((t) => t.key !== "weekly") : all;

  return (
    <div className={`grid gap-1.5 rounded-2xl bg-card p-1.5 ${tabs.length === 3 ? "grid-cols-3" : "grid-cols-4"}`}>
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          className={`whitespace-nowrap rounded-xl py-2.5 text-center text-[13px] font-semibold transition-colors ${
            board === t.key ? "bg-brand text-white shadow-sm" : "text-muted"
          }`}
        >
          {t.label}
        </Link>
      ))}
    </div>
  );
}
