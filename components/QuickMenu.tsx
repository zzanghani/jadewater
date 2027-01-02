import Link from "next/link";
import { pathAllowed, type ModuleKey } from "@/lib/modules";

const ALL_ITEMS = [
  { href: "/closing", label: "마감입력", icon: PencilIcon },
  { href: "/schedule", label: "스케줄러", icon: ScheduleIcon },
  { href: "/receipts", label: "입고 입력", icon: BoxIcon },
  { href: "/expense", label: "현장지출", icon: ReceiptIcon },
  // 주간·월간·요일별 분석과 실시간 코스트는 한 화면(상단 탭)으로 묶었다.
  { href: "/analysis", label: "매출 분석", icon: TrendIcon },
  { href: "/payroll", label: "급여신고", icon: PayrollIcon },
] as const;

// 마스터는 마감입력·입고입력·현장지출처럼 매일 직접 입력하는 화면은 굳이
// 빠른메뉴에 안 두지만, 스케줄러는 전 매장을 훑어보는 용도라 남겨둔다.
const MASTER_EXCLUDED_HREFS: string[] = ["/closing", "/receipts", "/expense"];

// 게시판·메시지는 하단 탭으로 옮겨서 여기엔 안 둔다.
const TEAM_ITEMS = [
  { href: "/expense", label: "현장지출", icon: ReceiptIcon },
  { href: "/payment", label: "입금요청", icon: PaymentIcon },
  { href: "/review-report", label: "리뷰리포트", icon: StarIcon },
] as const;

const HR_ITEM = { href: "/hr", label: "HR", icon: HrIcon } as const;
// 월간계획 달력은 홈에서 빠지고(홈엔 "이번 주 일정" 띠만) 여기로 들어간다.
const PLAN_ITEM = { href: "/plan", label: "월간계획", icon: ScheduleIcon } as const;
// 금전대차 상환표 — 본사 마스터만 (남의 원금·상환액이 담긴다).
const LOAN_ITEM = { href: "/loans", label: "금전대차", icon: LoanIcon } as const;
const ACCOUNTS_ITEM = { href: "/accounts", label: "가입승인", icon: HrIcon } as const;
// 브랜드별 기능 모듈 켜고 끄기(결제 연동 전 수동 운영) — 본사 마스터만.
const BRAND_ITEM = { href: "/brand", label: "매장·직원 관리", icon: PuzzleIcon } as const;
const UPGRADE_ITEM = { href: "/upgrade", label: "추가 기능", icon: PuzzleIcon } as const;
const MODULES_ITEM = { href: "/modules", label: "기능 구독", icon: PuzzleIcon } as const;
const INVENTORY_ITEM = { href: "/inventory", label: "재고관리", icon: BoxIcon } as const;
// 앱 점검 — 매일 06시 자동 점검 결과를 보고 확인·피드백을 남기는 화면. 본사 마스터만.
const STABILITY_ITEM = { href: "/stability", label: "앱 점검", icon: ShieldCheckIcon } as const;
// R&D팀 전용 보기 전용 항목(스케줄러·실시간 코스트·요일별 분석) — 입력 권한은
// 없고 전 매장을 매장 선택 드롭다운으로 바꿔가며 조회만 한다.
const RND_VIEW_ITEMS = [
  { href: "/schedule", label: "스케줄러", icon: ScheduleIcon },
  // 요일별·코스트 탭이 있는 화면으로 들어간다.
  { href: "/weekday-analysis", label: "매출 분석", icon: TrendIcon },
] as const;
// 지점장(매장) 계정은 리뷰리포트가 하단 메뉴 대신 여기로 옮겨왔다.
const REVIEW_REPORT_ITEM = { href: "/review-report", label: "리뷰리포트", icon: StarIcon } as const;

// 직원(staff) 계정 — 입고입력·마감입력(마감보고)·메시지는 하단 메뉴로
// 옮기고, 스케줄러는 홈 화면 미리보기로 대체, 리뷰리포트·주간/월간
// 분석은 뺐다.
// GPS 출퇴근 — 소속 매장이 있는 계정(직원·지점장)이 찍고, 마스터는 기록 조회·위치 설정만.
const ATTENDANCE_ITEM = { href: "/attendance", label: "출퇴근", icon: ClockPinIcon } as const;
// 네이버 검색광고 주간 리포트 — 지점장(자기 매장)·마스터(전 매장).
const AD_REPORT_ITEM = { href: "/ad-report", label: "광고 리포트", icon: MegaphoneIcon } as const;
// 성과 확인 게시판 — 매일 아침 자동으로 올라오는 어제 광고 성과. 모든 지점장·마스터 (시범 범위와 무관).
const AD_BOARD_ITEM = { href: "/ad-report/board", label: "성과 확인", icon: ClipboardCheckIcon } as const;
// 체험단 검증 — 리뷰노트 지원자 블로그 자동 확인. 지점장(자기 매장)·마스터(전 매장).
const RECRUIT_ITEM = { href: "/recruit", label: "리뷰노트 체험단", icon: StarIcon } as const;
// 인스타 인플루언서 시딩 — 조건 탐색·DM 제안·비딩·방문 일정 → 지점장 결정. 지점장(자기 매장)·마스터(전 매장).
const SEEDING_ITEM = { href: "/seeding", label: "인플루언서 시딩", icon: MegaphoneIcon } as const;

const EMPLOYEE_ITEMS = [
  ATTENDANCE_ITEM,
  { href: "/board?category=공지사항", label: "공지사항", icon: BoardIcon },
  { href: "/expense", label: "현장지출", icon: ReceiptIcon },
  { href: "/cost", label: "실시간 코스트", icon: GaugeIcon },
  { href: "/my-review", label: "내 평가", icon: ReviewIcon },
] as const;

// 지점장·부점장·팀장도 평가 대상이라 자기평가를 쓴다.
const MY_REVIEW_ITEM = { href: "/my-review", label: "내 평가", icon: ReviewIcon } as const;

export default function QuickMenu({
  isMaster = false,
  teamOnly = false,
  employeeOnly = false,
  showHr = false,
  showInventory = false,
  showStoreOpsView = false,
  pendingAccountCount = 0,
  showAdReport = true,
  activeModules = null,
  showBrandAdmin = false,
}: {
  /** 셀프 온보딩으로 브랜드를 만든 계정(브랜드 관리자)에게 매장·직원 관리 메뉴를 보인다. */
  showBrandAdmin?: boolean;
  /** 브랜드가 켠 기능 모듈(lib/modules.ts). null 이면 제한 없음(본사 계정). */
  activeModules?: ModuleKey[] | null;
  isMaster?: boolean;
  /** 광고 리포트 시범 운영: 성수 점장만 true (마스터는 항상) */
  showAdReport?: boolean;
  teamOnly?: boolean;
  employeeOnly?: boolean;
  showHr?: boolean;
  showInventory?: boolean;
  showStoreOpsView?: boolean;
  pendingAccountCount?: number;
}) {
  // 게시판·메시지는 이제 본사 팀 계정도 하단 탭으로 오가서 여기엔 안 넣는다.
  const allItems = teamOnly
    ? [
        PLAN_ITEM,
        ...TEAM_ITEMS,
        ...(showHr ? [HR_ITEM] : []),
        ...(showInventory ? [INVENTORY_ITEM] : []),
        ...(showStoreOpsView ? RND_VIEW_ITEMS : []),
        ...(teamOnly && showAdReport ? [AD_REPORT_ITEM] : []),
      ]
    : employeeOnly
      ? EMPLOYEE_ITEMS
      : isMaster
        ? [PLAN_ITEM, ...ALL_ITEMS.filter((i) => !MASTER_EXCLUDED_HREFS.includes(i.href)), ATTENDANCE_ITEM, AD_REPORT_ITEM, AD_BOARD_ITEM, RECRUIT_ITEM, SEEDING_ITEM, HR_ITEM, ACCOUNTS_ITEM, LOAN_ITEM, MODULES_ITEM, STABILITY_ITEM]
        : [...(showBrandAdmin ? [BRAND_ITEM, UPGRADE_ITEM] : []), ATTENDANCE_ITEM, ...ALL_ITEMS, REVIEW_REPORT_ITEM, ...(showAdReport ? [AD_REPORT_ITEM] : []), AD_BOARD_ITEM, RECRUIT_ITEM, SEEDING_ITEM, HR_ITEM, MY_REVIEW_ITEM];
  // 브랜드가 끈 기능 모듈의 화면은 메뉴에서 뺀다(lib/modules.ts).
  const items = allItems.filter((i) => pathAllowed(i.href, activeModules));

  return (
    <section>
      <h2 className="mb-3 text-sm font-semibold text-foreground">빠른 메뉴</h2>
      <div className="grid grid-cols-3 gap-2">
        {items.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="relative flex flex-col items-center gap-2 rounded-2xl border border-border bg-card px-2 py-3 text-center transition-colors hover:border-brand"
          >
            <span className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-brand-light text-brand-dark ring-1 ring-inset ring-black/20">
              <Icon />
              {href === "/accounts" && pendingAccountCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-red-500" />
              )}
            </span>
            <span className="text-[11px] font-medium leading-tight text-foreground">
              {label}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

function BoardIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 4h16v13H8l-4 4Z" />
      <path d="M8 9h8M8 13h5" />
    </svg>
  );
}

function PencilIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

function ScheduleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
      <path d="M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01" />
    </svg>
  );
}

function BoxIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 8 12 3 3 8v8l9 5 9-5Z" />
      <path d="M3 8l9 5 9-5" />
      <path d="M12 13v8" />
    </svg>
  );
}

function ReceiptIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 3h12v18l-3-2-3 2-3-2-3 2Z" />
      <path d="M9 8h6M9 12h6" />
    </svg>
  );
}

// 금전대차 — 주고받는 화살표.
function LoanIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 8h13l-3-3M20 16H7l3 3" />
    </svg>
  );
}

// 급여신고 — 지폐 모양.
function PayrollIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="6" width="20" height="12" rx="2" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M6 12h.01M18 12h.01" />
    </svg>
  );
}

function TrendIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 17 9 11l4 4 8-8" />
      <path d="M15 7h6v6" />
    </svg>
  );
}

// 내 평가 — 체크리스트 모양. HR 아이콘(사람)과 헷갈리지 않게 구분한다.
function ReviewIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 4h8a2 2 0 0 1 2 2v13a1 1 0 0 1-1.5.87L12 17.5l-4.5 2.37A1 1 0 0 1 6 19V6a2 2 0 0 1 2-2Z" />
      <path d="m9.5 9.5 1.5 1.5 3.5-3.5" />
    </svg>
  );
}

function StarIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="m12 3 2.6 5.7 6.2.6-4.7 4.2 1.4 6.1L12 16.9 6.5 19.6l1.4-6.1-4.7-4.2 6.2-.6Z" />
    </svg>
  );
}

function PaymentIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="6" width="18" height="13" rx="2" />
      <path d="M3 10h18" />
      <path d="M7 15h4" />
    </svg>
  );
}

function HrIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9" cy="8" r="3" />
      <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" />
      <path d="M17 8h4M19 6v4" />
    </svg>
  );
}

function ClipboardCheckIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <path d="M9 4V3h6v1" />
      <path d="M9 13l2 2 4-4" />
    </svg>
  );
}

function MegaphoneIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 10v4a1 1 0 0 0 1 1h3l7 4V5L7 9H4a1 1 0 0 0-1 1Z" />
      <path d="M17 9a4 4 0 0 1 0 6" />
    </svg>
  );
}

function ClockPinIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v4l2.5 2" />
    </svg>
  );
}

// 기능 구독 — 퍼즐 조각.
function PuzzleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 3a2 2 0 0 1 2 2v1h3a1 1 0 0 1 1 1v3h1a2 2 0 1 1 0 4h-1v3a1 1 0 0 1-1 1h-3v1a2 2 0 1 1-4 0v-1H5a1 1 0 0 1-1-1v-3h1a2 2 0 1 0 0-4H4V7a1 1 0 0 1 1-1h3V5a2 2 0 0 1 2-2Z" />
    </svg>
  );
}

function GaugeIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 14a8 8 0 1 1 16 0" />
      <path d="M12 14 16 9" />
      <path d="M12 17.5h.01" />
    </svg>
  );
}

function ShieldCheckIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3 4.5 6v5.5c0 4.4 3.2 8 7.5 9.5 4.3-1.5 7.5-5.1 7.5-9.5V6L12 3Z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}
