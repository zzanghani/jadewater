import Link from "next/link";
import { NOTICE, WORK_CATEGORIES } from "@/lib/board";

export default function BoardTopTabs({
  active,
  statusSuffix = "",
  employee = false,
}: {
  active: "notice" | "tasks" | "work" | "weekly";
  statusSuffix?: string;
  /** 직원·파트타이머 계정 — 공지사항과 할 일만 보인다. */
  employee?: boolean;
}) {
  const all = [
    { key: "notice", label: "공지사항", href: `/board?category=${encodeURIComponent(NOTICE)}${statusSuffix}` },
    { key: "tasks", label: "할 일", href: "/board/tasks" },
    { key: "work", label: "업무게시판", href: `/board?category=${encodeURIComponent(WORK_CATEGORIES[0])}${statusSuffix}` },
    { key: "weekly", label: "주간보고", href: "/weekly-report" },
  ] as const;
  const tabs = employee ? all.filter((t) => t.key === "notice" || t.key === "tasks") : all;

  return (
    <div className={`grid gap-1.5 rounded-2xl bg-card p-1.5 ${tabs.length === 2 ? "grid-cols-2" : "grid-cols-4"}`}>
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          className={`whitespace-nowrap rounded-xl py-2.5 text-center text-[13px] font-semibold transition-colors ${
            active === t.key ? "bg-brand text-white shadow-sm" : "text-muted"
          }`}
        >
          {t.label}
        </Link>
      ))}
    </div>
  );
}
