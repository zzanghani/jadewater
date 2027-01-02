export type Role = 'owner' | 'staff'

export type ProfileStatus = 'pending' | 'approved' | 'rejected' | 'deleted'

export type Department = 'design' | 'marketing' | 'ops' | 'rnd'

export const DEPARTMENT_LABELS: Record<Department, string> = {
  design: '디자인',
  marketing: '마케팅',
  ops: '운영',
  rnd: 'RnD',
}

// 우리 매장 피드 — praise=칭찬 카드(전 매장 공개), handover=오늘의 한마디(그 매장만)
export type StoreFeedKind = 'praise' | 'handover'
export type StoreFeedPost = {
  id: string
  store_id: string
  kind: StoreFeedKind
  author_id: string
  target_id: string | null
  body: string
  created_at: string
}

// 업무(할 일) — 한 줄 + 담당자 + 기한. 끝내면 완료 보고 한 줄을 남긴다.
export type WorkTaskStatus = 'todo' | 'doing' | 'done'
export type WorkTaskRepeat = 'none' | 'weekly' | 'monthly'
export type WorkTask = {
  id: string
  store_id: string
  title: string
  note: string | null
  assignee_id: string | null
  created_by: string
  due_date: string | null
  repeat: WorkTaskRepeat
  status: WorkTaskStatus
  done_note: string | null
  done_at: string | null
  done_by: string | null
  created_at: string
  updated_at: string
}

export type Profile = {
  id: string
  email: string
  name: string
  role: Role
  status: ProfileStatus
  store_id: string | null
  department: Department | null
  avatar_path: string | null
  created_at: string
  /** 앱에서 계정 삭제(탈퇴)를 완료한 시각. 있으면 status = 'deleted', 개인정보는 익명화됨 */
  deleted_at: string | null
  /** 셀프 온보딩으로 브랜드를 만든 계정(브랜드 관리자). 그린 DB에만 있는 칸 — 블루에서는 조회하지 말 것 */
  is_brand_admin?: boolean
}

// 브랜드 매장 초대 코드 (supabase/migration_self_onboarding.sql) — 그린에만 있다
export type BrandInvite = {
  code: string
  brand_id: string
  store_id: string
  role: 'staff' | 'owner'
  created_by: string
  created_at: string
  expires_at: string
  used_count: number
  revoked_at: string | null
}

// 브랜드 — 베스트메이트컴퍼니 아래의 사업 브랜드(제이드앤워터 / 정다미).
// 헤더 로고와 화면 톤, 리뷰 수집 검색어가 브랜드 단위로 갈린다.
export type Brand = {
  id: string
  name: string
  sort_order: number
  // 비어 있으면 헤더에 로고 대신 브랜드명을 글자로 보여준다.
  logo_path: string | null
  theme_class: string
  review_keyword: string | null
  blog_match_token: string | null
  created_at: string
}

// 브랜드별 기능 모듈 구독 — lib/modules.ts 의 모듈 키 기준.
export type BrandModule = {
  brand_id: string
  module_key: string
  status: 'active' | 'trial' | 'inactive'
  trial_ends_at: string | null
  activated_at: string
  updated_at: string
  updated_by: string | null
  note: string | null
}

export type Store = {
  id: string
  name: string
  sort_order: number
  brand_id: string
  // 매장 라벨 색과 사람 이름 옆에 붙는 짧은 태그. 예전에는 매장 이름 글자를
  // 매칭해서 뽑았는데, 브랜드가 늘면 "정다미 서울역점"이 "제이드앤워터
  // 서울역점"으로 오인식돼서 컬럼 값으로 옮겼다.
  color: string
  short_label: string | null
  // 런치/디너 객수를 나눠 받을지. 하남처럼 브레이크타임이 없는 매장은 false.
  uses_service_split: boolean
  // 네이버 블로그 글이 이 매장 얘기인지 판별할 지역 키워드.
  blog_keywords: string[]
  google_place_id: string | null
  naver_place_id: string | null
  kakao_place_id: string | null
  created_at: string
}

export type DailyClosing = {
  id: string
  date: string
  store_id: string

  lunch_guests: number
  dinner_guests: number
  total_guests: number
  lunch_teams: number
  dinner_teams: number
  total_teams: number
  visit_teams: number

  card_sales: number
  cash_sales: number
  easypay_sales: number
  discount_amount: number
  payment_sales_total: number

  food_sales: number
  beverage_sales: number
  wine_sales: number
  rental_sales: number
  category_sales_total: number

  coupang_eats_sales: number
  baemin_sales: number
  delivery_sales_total: number

  grand_total: number

  notes: string | null
  created_by: string
  updated_by: string | null
  created_at: string
  updated_at: string
}

type DailyClosingGenerated =
  | 'total_guests'
  | 'total_teams'
  | 'payment_sales_total'
  | 'category_sales_total'
  | 'delivery_sales_total'
  | 'grand_total'

export type PaymentRequest = {
  id: string
  store_id: string | null
  department: Department | null
  vendor_name: string
  amount: number
  bank_name: string | null
  account_number: string | null
  /** 급여 요청 — 그 매장 지점장과 본사 마스터만 등록·조회 (RLS) */
  is_payroll: boolean
  completed_at: string | null
  created_by: string
  created_at: string
}

export type ReceiptCategory = '식재료' | '음료재료' | '소모품' | '기타'

export type Receipt = {
  id: string
  date: string
  store_id: string
  supplier: string
  items: string | null
  amount: number
  category: ReceiptCategory
  created_by: string
  created_at: string
}

export type HiddenSupplier = {
  id: string
  store_id: string
  supplier: string
  hidden_by: string
  hidden_at: string
}

export type LineItem = {
  name: string
  amount: number
  note?: string
}

export type LaborItem = LineItem & {
  type: '정직원' | '파트타이머'
  deduction?: number
}

export type UtilityCategory =
  | '임대료(수수료)'
  | '전기요금'
  | '가스요금'
  | '수도요금'
  | '관리비'
  | '기타'

export type UtilityItem = LineItem & {
  type: UtilityCategory
}

export type MonthlySettlement = {
  id: string
  store_id: string
  month: string
  manager_name: string | null

  labor_items: LaborItem[]
  utility_items: UtilityItem[]
  hq_fee_items: LineItem[]

  pension_reserve: number
  vat_reserve: number
  corp_tax_reserve: number
  hq_operating_reserve: number
  /** 쿠팡이츠·배민 수수료 — 배달매출의 25% 자동계산 */
  delivery_platform_fee: number
  reserve_carryover: number
  reserve_deduction: number
  discount_amount: number

  notes: string | null
  created_by: string
  updated_by: string | null
  created_at: string
  updated_at: string
}

export type ReviewPlatform = '네이버' | '카카오맵' | '구글'

export type ReviewPlatformStat = {
  id: string
  store_id: string
  date: string
  platform: ReviewPlatform
  rating: number
  review_count: number
  change_count: number
  created_at: string
}

export type Review = {
  id: string
  store_id: string
  date: string
  platform: ReviewPlatform
  rating: number
  body: string
  source_review_id: string | null
  created_at: string
}

export type ReviewAiSummary = {
  id: string
  store_id: string
  date: string
  summary: string
  created_at: string
}

export type BlogPost = {
  id: string
  store_id: string
  date: string
  posted_at: string | null
  title: string
  body: string | null
  blogger_name: string | null
  url: string
  created_at: string
}

export type PushSubscriptionRow = {
  id: string
  user_id: string
  store_id: string | null
  endpoint: string
  p256dh: string
  auth: string
  created_at: string
}

export type FieldExpenseCategory =
  | '식자재'
  | '소모품'
  | '유류비'
  | '복리후생'
  | '운영'
  | '마케팅'
  | '기타'

export type FieldExpensePaymentMethod = '법인카드' | '현금'

export type FieldExpense = {
  id: string
  store_id: string
  date: string
  category: FieldExpenseCategory
  description: string
  amount: number
  payment_method: FieldExpensePaymentMethod
  receipt_photo_path: string | null
  created_by: string
  created_at: string
}

/** 프리랜서 = 3.3% 사업소득 원천징수 신고자 */
export type PayrollPosition = '점장' | '부점장' | '팀장' | '사원' | '파트타이머' | '프리랜서'

export type PayrollEntry = {
  id: string
  store_id: string
  /** 해당 월의 1일 (YYYY-MM-01) */
  month: string
  employee_name: string
  position: PayrollPosition | null
  /** 계약총급여. 파트타이머는 시급 × 근무시간 계산값 */
  base_pay: number
  bonus: number
  extra_pay: number
  hourly_rate: number | null
  work_hours: number | null
  notes: string | null
  created_by: string
  updated_by: string | null
  created_at: string
  updated_at: string
}

/** 금전대차 상환표 한 줄 — 매장·투자자별 투자금과 상환액 (마스터 전용) */
export type LoanRepayment = {
  id: string
  store_name: string
  investor_name: string
  principal: number
  repaid: number
  notes: string | null
  sort_order: number
  created_by: string
  updated_by: string | null
  created_at: string
  updated_at: string
}

export type LoanEventKind = 'repay' | 'invest'

/** 상환/투자 기록 한 건 — 상환 합계는 repaid에, 투자 증감은 principal에 트리거로 반영된다 */
export type LoanRepaymentEvent = {
  id: string
  loan_id: string
  paid_on: string
  amount: number
  // 'repay' 상환(기본) | 'invest' 투자금 추가
  kind: LoanEventKind
  notes: string | null
  created_by: string
  created_at: string
}

/** 매장 좌표·허용 반경 — GPS 출퇴근 판정 기준. 관리자가 매장 단위로 정한다. */
export type StoreLocation = {
  store_id: string
  lat: number
  lng: number
  radius_m: number
  address: string | null
  updated_by: string | null
  updated_at: string
}

export type AttendanceType = 'IN' | 'OUT'

/** 출근/퇴근 기록 한 건. 판정 당시 매장 기준값(store_*)을 함께 보존한다. */
export type AttendanceRecord = {
  id: string
  client_record_id: string
  user_id: string
  store_id: string
  type: AttendanceType
  recorded_at: string
  server_received_at: string
  lat: number
  lng: number
  accuracy_m: number
  distance_m: number
  store_lat: number
  store_lng: number
  store_radius_m: number
  flagged: boolean
  device_info: string | null
  // 스케줄 대비: 비교한 예정 시각(출근=시작, 퇴근=종료)과 분 차이(출근 +는 지각, 퇴근 −는 조퇴)
  scheduled_at: string | null
  diff_minutes: number | null
  shift_id: string | null
}

/** 매장별 네이버 검색광고 API 키·예산 (본사 마스터만 읽고 쓴다) */
export type StoreAdAccount = {
  store_id: string
  naver_customer_id: string
  naver_api_key: string
  naver_secret_key: string
  monthly_budget: number | null
  target_cpa: number | null
  enabled: boolean
  updated_by: string | null
  updated_at: string
}

/** 매장·날짜별 토스 결제 집계 (광고 효율 분석용) */
export type TossDailySales = {
  store_id: string
  date: string
  sales: number
  orders: number
  card: number
  cash: number
  easypay: number
  external: number
  delivery: number
  discount: number
  by_hour: Record<string, number> | null
  synced_at: string
}

/** 매장·날짜별 네이버 검색광고 성과 */
export type AdDailyStats = {
  store_id: string
  date: string
  imp: number
  clk: number
  cost: number
  conv: number
  synced_at: string
}

/** 토스플레이스 앱 인증 키 (단일 행, 본사 마스터만) */
export type TossSettings = {
  id: number
  access_key: string
  access_secret: string
  /** 웹훅 서명 검증 키 (개발자센터 웹훅에 넣은 값과 같아야 한다) */
  webhook_secret: string | null
  updated_by: string | null
  updated_at: string
}

/** 토스 앱이 설치된 매장 (웹훅 app.installation.created.v1로 들어온다) */
export type TossInstallation = {
  merchant_id: string
  merchant_name: string | null
  business_number: string | null
  installed_at: string
  removed_at: string | null
}

/** 매장 ↔ 토스 가맹점 ID */
export type StoreTossMerchant = {
  store_id: string
  merchant_id: string
  merchant_name: string | null
  is_test: boolean
  updated_by: string | null
  updated_at: string
  /** 번호가 바뀌기 전 상점 번호 (prev_until까지의 매출은 이 번호로 읽는다) */
  prev_merchant_id: string | null
  prev_until: string | null
}

/** ad_weekly_reports.report 컬럼 — lib/adReport의 AdStoreReport를 JSON으로 저장한 것 */
export type AdStoreReportJson = Record<string, unknown>

export type MonthlyPlanType = 'task' | 'vacation'

export type MonthlyPlan = {
  id: string
  title: string
  description: string | null
  plan_type: MonthlyPlanType
  start_date: string
  end_date: string
  start_time: string | null
  color: string
  created_by: string
  created_at: string
}

export type MonthlyPlanFollower = {
  id: string
  plan_id: string
  user_id: string
  confirmed: boolean
  created_at: string
}

export type MonthlyPlanComment = {
  id: string
  plan_id: string
  body: string
  created_by: string
  created_at: string
}

export type MonthlyPlanAttachment = {
  id: string
  comment_id: string
  storage_path: string
  file_name: string
  created_by: string
  created_at: string
}

export type BoardCategory = '공지사항' | '마케팅' | '운영HR' | '디자인' | 'R&D'

export type BoardPost = {
  id: string
  category: BoardCategory
  title: string
  body: string
  created_by: string
  requester_confirmed: boolean
  completed_at: string | null
  created_at: string
}

export type BoardPostFollower = {
  id: string
  post_id: string
  user_id: string
  confirmed: boolean
  created_at: string
}

export type BoardComment = {
  id: string
  post_id: string
  body: string
  created_by: string
  created_at: string
}

export type BoardAttachment = {
  id: string
  post_id: string | null
  comment_id: string | null
  storage_path: string
  file_name: string
  created_by: string
  created_at: string
}

export type WeeklySalesRow = {
  label: string
  lastWeek: string
  thisWeek: string
}

export type WeeklyReport = {
  id: string
  store_id: string
  week_start: string
  goals: string[]
  hr_items: string[]
  sales_notes: string[]
  sales_table: WeeklySalesRow[]
  issues: string[]
  kitchen_items: string[]
  hall_items: string[]
  created_by: string
  updated_by: string | null
  created_at: string
  updated_at: string
  archived_at: string | null
}

export type ScheduleRole = '점장' | '부점장' | '팀장' | '사원' | '파트타이머'

export type EmployeeDepartment = '경영진' | '관리팀' | '마케팅팀' | '슈퍼바이저' | '디자인팀'
export type EmployeeTeam = '홀' | '키친'
export type EmploymentType = '정직원' | 'PT'

export const EMPLOYEE_DEPARTMENTS: EmployeeDepartment[] = [
  '경영진',
  '관리팀',
  '마케팅팀',
  '슈퍼바이저',
  '디자인팀',
]

// store_id가 있으면 매장 소속, department가 있으면 MSO운영회사 소속 —
// 반드시 둘 중 하나만 채워진다(DB 체크 제약과 동일).
export type Employee = {
  id: string
  store_id: string | null
  department: EmployeeDepartment | null
  team: EmployeeTeam | null
  employment_type: EmploymentType
  name: string
  position: ScheduleRole
  phone: string | null
  email: string | null
  address: string | null
  birthday: string | null
  hire_date: string
  health_cert_issued_at: string | null
  resigned_at: string | null
  // 로그인 계정(auth.users) 연결. 지점장이 직원 리스트에서 붙여준다.
  // 연결돼 있어야 부점장·팀장이 기록을 남기고, 본인이 칭찬을 볼 수 있다.
  user_id: string | null
  created_by: string
  updated_by: string | null
  created_at: string
  updated_at: string
}

// 사건 기록 — 점장·부점장·팀장이 그날그날 남기는 짧은 칭찬/지적.
// 분기 말 근무평가에서 문항별 근거 자료로 붙는다.
export type EmployeeRecordKind = '칭찬' | '지적'

export type EmployeeRecord = {
  id: string
  employee_id: string
  store_id: string | null
  kind: EmployeeRecordKind
  body: string
  occurred_on: string
  eval_item: string | null
  eval_item_source: 'ai' | 'manual'
  // 칭찬은 저장 즉시 true, 지적은 면담 때 공개할 때까지 false.
  shared_with_employee: boolean
  created_by: string
  created_at: string
  edited_at: string | null
  edit_count: number
}

// 근무평가 — 1차(점장)/2차(부점장·팀장·SV) 점수를 각각 담고,
// 확정 시점의 총점·등급을 굳혀 둔다.
export type PerformanceReview = {
  id: string
  employee_id: string
  store_id: string | null
  period: string
  rubric_key: string
  first_scores: Record<string, number>
  first_comment: string | null
  first_by: string | null
  first_submitted_at: string | null
  second_scores: Record<string, number>
  second_comment: string | null
  second_by: string | null
  second_submitted_at: string | null
  // 자기평가 — 점수에 반영하지 않고 면담에서 갭을 보여주는 용도.
  self_scores: Record<string, number>
  self_submitted_at: string | null
  next_goals: string | null
  midterm_good: string | null
  midterm_improve: string | null
  midterm_at: string | null
  demotion_reason: string | null
  total_score: number | null
  grade: 'S' | 'A' | 'B' | 'C' | 'D' | null
  finalized_at: string | null
  created_at: string
  updated_at: string
}

// 매장 지문인식 근태를 월말에 옮겨 담는 표. 분기 3개월치를 합산해
// 근무평가의 근태 문항을 자동 채점한다.
export type EmployeeAttendance = {
  id: string
  employee_id: string
  store_id: string | null
  month: string
  late_count: number
  absent_count: number
  unauthorized_count: number
  note: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export type DamageCategory = '기물' | '비품' | '시설' | '식자재' | '기타'
export type DamageStatus = '확인중' | '처리완료' | '경고' | '변상'

// 자산 분실·파손 기록. 한 달 3건 이상이면 근무평가 등급이 한 단계 내려간다.
export type DamageRecord = {
  id: string
  store_id: string
  employee_id: string | null
  occurred_on: string
  category: DamageCategory
  item_name: string
  quantity: number
  reason: string | null
  status: DamageStatus
  action_note: string | null
  amount: number | null
  created_by: string
  created_at: string
  updated_at: string
}

// 점장 분기 평가 — 직원 평가와 배점 구조가 달라 표를 따로 쓴다.
export type ManagerReview = {
  id: string
  employee_id: string
  store_id: string | null
  period: string
  scores: Record<string, number>
  auto_snapshot: Record<string, unknown>
  comment: string | null
  gate_exempt: boolean
  gate_applied: boolean
  quarter_profit: number | null
  total_score: number | null
  grade: 'S' | 'A' | 'B' | 'C' | 'D' | null
  finalized_at: string | null
  finalized_by: string | null
  created_at: string
  updated_at: string
}

export type ScheduleShift = {
  id: string
  store_id: string
  date: string
  role: ScheduleRole
  employee_name: string
  start_time: string
  end_time: string
  break_minutes: number
  notes: string | null
  batch_id: string | null
  created_by: string
  updated_by: string | null
  created_at: string
  updated_at: string
}

// 근무 빠른입력 프리셋(오픈조/미들조/마감조 등) — 매장마다 직접 정한다.
export type ScheduleShiftPreset = {
  id: string
  store_id: string
  name: string
  start_time: string
  end_time: string
  break_minutes: number
  created_by: string
  updated_by: string | null
  created_at: string
  updated_at: string
}

export type InventorySection = '홀' | '주방'

export type InventoryItem = {
  id: string
  store_id: string
  section: InventorySection
  name: string
  unit: string | null
  notes: string | null
  created_by: string
  updated_by: string | null
  created_at: string
  updated_at: string
}

export type InventoryCount = {
  id: string
  item_id: string
  store_id: string
  date: string
  quantity: number
  // 주방 품목만 채워짐(홀 소모품은 계속 null) — 생산량 예측용.
  produced_quantity: number | null
  created_by: string
  updated_by: string | null
  created_at: string
  updated_at: string
}

export type DirectMessage = {
  id: string
  sender_id: string
  recipient_id: string
  body: string
  read_at: string | null
  created_at: string
}

export type ChatRoom = {
  id: string
  name: string
  created_by: string
  store_id: string | null
  created_at: string
}

export type ChatRoomMember = {
  id: string
  room_id: string
  user_id: string
  last_read_at: string | null
  created_at: string
}

export type ChatMessage = {
  id: string
  room_id: string
  sender_id: string
  body: string
  created_at: string
}

// 체험단 지원자 검증 (supabase/migration_recruit_applicants.sql)
export type RecruitApplicant = {
  id: string
  store_id: string
  campaign_id: string
  campaign_title: string | null
  blog_id: string
  applicant_name: string | null
  rn: Record<string, unknown> | null
  metrics: Record<string, unknown> | null
  score: number | null
  grade: string | null
  flags: string[]
  checked_at: string | null
  selected: boolean
  // 리뷰노트 지원 번호(applyId) — 선정 반영할 때 씀
  apply_id: string | null
  // 선정 이후(체험 진행) — migration_recruit_visits.sql
  visit_at: string | null
  visit_party: number | null
  visit_note: string | null
  visited_at: string | null
  no_show: boolean
  review_url: string | null
  review_at: string | null
  review_ranks: Record<string, number | null> | null
  rn_status: string | null
  visit_source: string | null
  visit_contact: string | null
  visit_updated_at: string | null
  // 선정 안내 문자 (migration_recruit_notify.sql) — 보낸 시각, 실패 사유, 번호 뒷 4자리
  notify_sent_at: string | null
  notify_error: string | null
  notify_to: string | null
  created_by: string | null
  created_at: string
}

export type RecruitRoundStatus = 'draft' | 'confirmed' | 'registered' | 'selecting' | 'approved' | 'done'

// 체험단 모집 회차 (supabase/migration_recruit_rounds.sql)
// ── 인스타 인플루언서 시딩 ───────────────────────────────────────────────
export type SeedingCandidateStatus =
  | 'found' | 'rejected' | 'dm_approved' | 'dm_sent' | 'negotiating' | 'agreed'
  | 'scheduled' | 'approved' | 'declined' | 'done' | 'no_reply' | 'failed'

export type SeedingPlatform = 'instagram' | 'tiktok' | 'xiaohongshu'

export type SeedingTerms = {
  meal_krw: number
  collab: boolean
  secondary_use: boolean
  // 2차 가공 세부 — 기간(개월), 범위(sns 재게시만 / ads 유료 광고 포함), 원작자 표기
  secondary_use_months?: number | null
  secondary_use_scope?: 'sns' | 'ads' | null
  bonus_views: number
  bonus_krw: number
  // 구간 보너스 — 기준을 넘은 뒤 step_views 마다 step_krw 추가, cap_krw(0=없음)까지
  bonus_step_views?: number | null
  bonus_step_krw?: number | null
  bonus_cap_krw?: number | null
  // true 이면 2차 가공을 허락한 경우(secondary_use=true)에만 보너스를 준다
  bonus_needs_secondary?: boolean | null
  // 고정 보수(현금, 원). 게시 확인 뒤 지급. 없으면 0/null
  fee_krw?: number | null
  note?: string | null
}

export type SeedingSettings = {
  store_id: string
  enabled: boolean
  min_followers: number
  // 팔로워 상한. 0 = 상한 없음
  max_followers: number
  // 한국 거주 외국인(교환학생·유학생) 우선
  prefer_kr_residents: boolean
  min_reel_views: number
  // 최근 영상 10개 중앙값의 최소(0이면 보지 않음) — 평균과 둘 다 넘어야 새 후보로 받는다
  min_median_views: number
  // 루키 트랙 기준(식사권+조회수 보너스만). rookie_min_views 가 0이면 루키 트랙을 쓰지 않는다
  rookie_min_followers: number
  rookie_max_followers: number
  rookie_min_views: number
  countries: string[]
  // 국내 지역 대상: 소개글·게시글에 이 단어가 있는 계정만. 비어 있으면 조건 없음
  local_keywords: string[]
  search_hashtags: string[]
  search_locations: string[]
  offer_meal_krw: number
  max_meal_krw: number
  offer_collab: boolean
  offer_secondary_use: boolean
  // 2차 가공을 선택 사항으로 — 허락한 사람에게만 조회수 보너스
  secondary_optional: boolean
  bonus_views: number
  bonus_krw: number
  max_bonus_krw: number
  // 구간 보너스: 기준 이후 bonus_step_views 마다 bonus_step_krw 추가(0이면 없음), 총액 상한(0이면 없음)
  bonus_step_views: number
  bonus_step_krw: number
  bonus_total_cap_krw: number
  // 고정 보수 2단 — 최근 영상 중앙값 조회수가 tier2 이상이면 tier2 금액, tier1 이상이면 tier1 금액. 0원이면 그 구간 없음
  fee_tier1_views: number
  fee_tier1_krw: number
  fee_tier2_views: number
  fee_tier2_krw: number
  daily_dm_cap: number
  require_dm_approval: boolean
  sender_account: 'official' | 'burner'
  brief: string | null
  // 플랫폼 확장
  platforms: SeedingPlatform[]
  tiktok_hashtags: string[]
  xhs_keywords: string[]
  tiktok_sender: 'official' | 'burner'
  xhs_sender: 'official' | 'burner'
  secondary_use_months: number
  secondary_use_scope: 'sns' | 'ads'
  secondary_use_credit: boolean
  // 일정 역산 기준
  buffer_days: number
  upload_lead_days: number
  negotiation_days: number
  updated_by: string | null
  updated_at: string
}

export type SeedingTarget = {
  id: string
  store_id: string
  name: string
  countries: string[]
  peak_start: string
  peak_end: string | null
  source: 'holiday' | 'manual'
  holiday_key: string | null
  buffer_days: number
  upload_lead_days: number
  negotiation_days: number
  status: 'active' | 'done' | 'cancelled'
  note: string | null
  created_by: string | null
  created_at: string
}

export type SeedingReel = { url: string; views: number | null; posted_at: string | null; caption: string | null }

export type SeedingCandidate = {
  id: string
  store_id: string
  platform: SeedingPlatform
  // 플랫폼 아이디(이름은 역사적 이유로 ig_handle — 틱톡·샤오홍슈도 여기에)
  ig_handle: string
  linked_accounts: Partial<Record<SeedingPlatform | 'youtube', string>> | null
  ig_user_id: string | null
  display_name: string | null
  country: string | null
  language: string | null
  followers: number | null
  avg_reel_views: number | null
  max_reel_views: number | null
  recent_reels: SeedingReel[] | null
  bio: string | null
  // 한국 거주·유학생으로 보이는 근거(작업기가 소개글에서 찾음)
  resident_hint: string | null
  score: number | null
  status: SeedingCandidateStatus
  proposed_terms: SeedingTerms | null
  agreed_terms: SeedingTerms | null
  visit_at: string | null
  visit_party: number | null
  ai_summary: string | null
  manager_decision: 'approve' | 'decline' | null
  decided_by: string | null
  decided_at: string | null
  manager_note: string | null
  // 발송 전 확인: 저장해 둔 첫 DM 초안과 지점장 '진행' 시각
  dm_draft: string | null
  dm_draft_ko: string | null
  dm_draft_at: string | null
  dm_confirmed_at: string | null
  dm_confirmed_by: string | null
  // 처음 DM을 보낸 계정 — 'official' | 'burner'. 답장도 이 계정에서 확인한다
  sent_via: string | null
  dm_sent_at: string | null
  last_message_at: string | null
  last_in_at: string | null
  notified_at: string | null
  worker_note: string | null
  target_id: string | null
  visited_at: string | null
  uploaded_at: string | null
  upload_url: string | null
  upload_views: number | null
  followup_at: string | null
  // 사람이 직접 보내려고 세워 둔 글(상대 언어·한국어 원문). 작업기가 보내면 비운다
  // 투트랙: creator=검증된 크리에이터(현금 고정 보수 대상), rookie=가능성을 보는 루키(식사권+보너스만). 예전 후보는 null 일 수 있다
  track: 'rookie' | 'creator' | null
  manager_msg: string | null
  manager_msg_ko: string | null
  manager_msg_at: string | null
  manager_msg_by: string | null
  found_at: string
  created_at: string
  updated_at: string
}

export type SeedingMessage = {
  id: string
  candidate_id: string
  direction: 'out' | 'in'
  source: 'ai' | 'manager' | 'influencer' | 'system'
  text: string
  lang: string | null
  translated_ko: string | null
  sent_at: string
}

export type RecruitRound = {
  id: string
  store_id: string
  status: RecruitRoundStatus
  campaign_id: string | null
  title: string | null
  offer: string | null
  keywords: string[]
  information: string | null
  possible_days: string | null
  possible_time: string | null
  schedule_information: string | null
  inf_num: number
  ai_drafted: boolean
  created_by: string | null
  confirmed_at: string | null
  approved_by: string | null
  approved_at: string | null
  // 맥미니 작업기가 마지막으로 한 일/오류 (migration_recruit_macmini.sql)
  macmini_note: string | null
  macmini_at: string | null
  // 리뷰 마감(리뷰노트 reviewEndAt)과 맥미니가 리뷰 현황을 마지막으로 맞춘 시각
  review_end_at: string | null
  progress_synced_at: string | null
  // 선정자 셀프 방문 예약 공개 링크 토큰 (/visit/<token>)
  booking_token: string
  created_at: string
  updated_at: string
}

export type AdChangeLog = {
  id: string;
  store_id: string;
  user_id: string | null;
  user_name: string | null;
  target_type: string;
  target_id: string;
  target_name: string | null;
  field: string;
  before_value: string | null;
  after_value: string | null;
  created_at: string;
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: Profile
        Insert: Partial<Profile> & { id: string; email: string; name: string }
        Update: Partial<Profile>
        Relationships: []
      }
      brands: {
        Row: Brand
        Insert: Partial<Brand> & { name: string }
        Update: Partial<Brand>
        Relationships: []
      }
      brand_invites: {
        Row: BrandInvite
        Insert: Partial<BrandInvite> & { code: string; brand_id: string; store_id: string; created_by: string }
        Update: Partial<BrandInvite>
        Relationships: []
      }
      brand_modules: {
        Row: BrandModule
        Insert: Partial<BrandModule> & { brand_id: string; module_key: string }
        Update: Partial<BrandModule>
        Relationships: []
      }
      stores: {
        Row: Store
        Insert: Partial<Store> & { name: string }
        Update: Partial<Store>
        Relationships: []
      }
      daily_closings: {
        Row: DailyClosing
        Insert: Partial<Omit<DailyClosing, DailyClosingGenerated>> & {
          date: string
          store_id: string
          created_by: string
        }
        Update: Partial<Omit<DailyClosing, DailyClosingGenerated>>
        Relationships: []
      }
      payment_requests: {
        Row: PaymentRequest
        Insert: Partial<PaymentRequest> & {
          vendor_name: string
          amount: number
          created_by: string
        }
        Update: Partial<PaymentRequest>
        Relationships: []
      }
      receipts: {
        Row: Receipt
        Insert: Partial<Receipt> & {
          date: string
          store_id: string
          supplier: string
          amount: number
          created_by: string
        }
        Update: Partial<Receipt>
        Relationships: []
      }
      hidden_suppliers: {
        Row: HiddenSupplier
        Insert: Partial<HiddenSupplier> & {
          store_id: string
          supplier: string
          hidden_by: string
        }
        Update: Partial<HiddenSupplier>
        Relationships: []
      }
      monthly_settlements: {
        Row: MonthlySettlement
        Insert: Partial<MonthlySettlement> & {
          store_id: string
          month: string
          created_by: string
        }
        Update: Partial<MonthlySettlement>
        Relationships: []
      }
      review_platform_stats: {
        Row: ReviewPlatformStat
        Insert: Partial<ReviewPlatformStat> & {
          store_id: string
          date: string
          platform: ReviewPlatform
        }
        Update: Partial<ReviewPlatformStat>
        Relationships: []
      }
      reviews: {
        Row: Review
        Insert: Partial<Review> & {
          store_id: string
          date: string
          platform: ReviewPlatform
          rating: number
          body: string
        }
        Update: Partial<Review>
        Relationships: []
      }
      review_ai_summaries: {
        Row: ReviewAiSummary
        Insert: Partial<ReviewAiSummary> & { store_id: string; date: string }
        Update: Partial<ReviewAiSummary>
        Relationships: []
      }
      blog_posts: {
        Row: BlogPost
        Insert: Partial<BlogPost> & { store_id: string; date: string; title: string; url: string }
        Update: Partial<BlogPost>
        Relationships: []
      }
      field_expenses: {
        Row: FieldExpense
        Insert: Partial<FieldExpense> & {
          store_id: string
          date: string
          category: FieldExpenseCategory
          description: string
          amount: number
          payment_method: FieldExpensePaymentMethod
          created_by: string
        }
        Update: Partial<FieldExpense>
        Relationships: []
      }
      loan_repayments: {
        Row: LoanRepayment
        Insert: Partial<LoanRepayment> & {
          store_name: string
          investor_name: string
          created_by: string
        }
        Update: Partial<LoanRepayment>
        Relationships: []
      }
      loan_repayment_events: {
        Row: LoanRepaymentEvent
        Insert: Partial<LoanRepaymentEvent> & {
          loan_id: string
          paid_on: string
          amount: number
          created_by: string
          kind?: LoanEventKind
        }
        Update: Partial<LoanRepaymentEvent>
        Relationships: []
      }
      store_locations: {
        Row: StoreLocation
        Insert: Partial<StoreLocation> & { store_id: string; lat: number; lng: number }
        Update: Partial<StoreLocation>
        Relationships: []
      }
      toss_daily_sales: {
        Row: TossDailySales
        Insert: Partial<TossDailySales> & { store_id: string; date: string }
        Update: Partial<TossDailySales>
        Relationships: []
      }
      ad_daily_stats: {
        Row: AdDailyStats
        Insert: Partial<AdDailyStats> & { store_id: string; date: string }
        Update: Partial<AdDailyStats>
        Relationships: []
      }
      store_monthly_targets: {
        Row: { store_id: string; month: string; target: number; updated_by: string | null; updated_at: string }
        Insert: { store_id: string; month: string; target: number; updated_by?: string | null; updated_at?: string }
        Update: Partial<{ store_id: string; month: string; target: number; updated_by: string | null; updated_at: string }>
        Relationships: []
      }
      ad_hourly_stats: {
        Row: { store_id: string; date: string; hour: number; imp: number; clk: number; cost: number; conv: number; synced_at: string }
        Insert: { store_id: string; date: string; hour: number; imp?: number; clk?: number; cost?: number; conv?: number; synced_at?: string }
        Update: Partial<{ store_id: string; date: string; hour: number; imp: number; clk: number; cost: number; conv: number; synced_at: string }>
        Relationships: []
      }
      toss_daily_items: {
        Row: { store_id: string; date: string; name: string; category: string; qty: number; amount: number; orders: number; synced_at: string }
        Insert: { store_id: string; date: string; name: string; category?: string; qty?: number; amount?: number; orders?: number; synced_at?: string }
        Update: Partial<{ store_id: string; date: string; name: string; category: string; qty: number; amount: number; orders: number; synced_at: string }>
        Relationships: []
      }
      store_search_settings: {
        Row: { store_id: string; terms: string[]; keywords: string[]; volumes: Record<string, number>; updated_by: string | null; updated_at: string; map_note: string | null; map_at: string | null }
        Insert: { store_id: string; terms?: string[]; keywords?: string[]; volumes?: Record<string, number>; updated_by?: string | null; updated_at?: string }
        Update: Partial<{ store_id: string; terms: string[]; keywords: string[]; volumes: Record<string, number>; updated_by: string | null; updated_at: string; map_note: string | null; map_at: string | null }>
        Relationships: []
      }
      stability_reports: {
        Row: { date: string; verdict: string; summary: string; fixed: string | null; todo: string | null; detail: string | null; created_at: string; updated_at: string; checked_at: string | null; checked_by: string | null }
        Insert: { date: string; verdict?: string; summary: string; fixed?: string | null; todo?: string | null; detail?: string | null; created_at?: string; updated_at?: string; checked_at?: string | null; checked_by?: string | null }
        Update: Partial<{ date: string; verdict: string; summary: string; fixed: string | null; todo: string | null; detail: string | null; created_at: string; updated_at: string; checked_at: string | null; checked_by: string | null }>
        Relationships: []
      }
      stability_feedback: {
        Row: { id: string; report_date: string | null; body: string; created_by: string | null; created_at: string; status: string; reply: string | null; replied_at: string | null }
        Insert: { id?: string; report_date?: string | null; body: string; created_by?: string | null; created_at?: string; status?: string; reply?: string | null; replied_at?: string | null }
        Update: Partial<{ id: string; report_date: string | null; body: string; created_by: string | null; created_at: string; status: string; reply: string | null; replied_at: string | null }>
        Relationships: []
      }
      stability_releases: {
        Row: { id: string; requested_by: string | null; requested_at: string; from_sha: string | null; to_sha: string | null; merge_sha: string | null; commits: unknown; sql_files: unknown; status: string; error: string | null }
        Insert: { id?: string; requested_by?: string | null; requested_at?: string; from_sha?: string | null; to_sha?: string | null; merge_sha?: string | null; commits?: unknown; sql_files?: unknown; status: string; error?: string | null }
        Update: Partial<{ id: string; requested_by: string | null; requested_at: string; from_sha: string | null; to_sha: string | null; merge_sha: string | null; commits: unknown; sql_files: unknown; status: string; error: string | null }>
        Relationships: []
      }
      ad_keyword_daily_stats: {
        Row: { store_id: string; date: string; keyword_id: string; keyword: string; campaign_id: string; campaign_name: string; campaign_tp: string | null; adgroup_id: string; adgroup_name: string; imp: number; clk: number; cost: number; conv: number; avg_rank: number | null; bid_amt: number | null; use_group_bid: boolean; quality_index: number | null; user_lock: boolean; status: string | null; synced_at: string }
        Insert: { store_id: string; date: string; keyword_id: string; keyword: string; campaign_id: string; campaign_name?: string; campaign_tp?: string | null; adgroup_id: string; adgroup_name?: string; imp?: number; clk?: number; cost?: number; conv?: number; avg_rank?: number | null; bid_amt?: number | null; use_group_bid?: boolean; quality_index?: number | null; user_lock?: boolean; status?: string | null; synced_at?: string }
        Update: Partial<{ store_id: string; date: string; keyword_id: string; keyword: string; campaign_id: string; campaign_name: string; campaign_tp: string | null; adgroup_id: string; adgroup_name: string; imp: number; clk: number; cost: number; conv: number; avg_rank: number | null; bid_amt: number | null; use_group_bid: boolean; quality_index: number | null; user_lock: boolean; status: string | null; synced_at: string }>
        Relationships: []
      }
      search_rank_daily: {
        Row: { store_id: string; date: string; keyword: string; map_rank: number | null; blog_hits: number; blog_posts: Record<string, unknown>[]; checked_at: string; map_deep_rank: number | null; map_pos: number | null; map_checked: number | null; map_name: string | null; map_deep_at: string | null }
        Insert: { store_id: string; date: string; keyword: string; map_rank?: number | null; blog_hits?: number; blog_posts?: Record<string, unknown>[]; checked_at?: string; map_deep_rank?: number | null; map_pos?: number | null; map_checked?: number | null; map_name?: string | null; map_deep_at?: string | null }
        Update: Partial<{ store_id: string; date: string; keyword: string; map_rank: number | null; blog_hits: number; blog_posts: Record<string, unknown>[]; checked_at: string; map_deep_rank: number | null; map_pos: number | null; map_checked: number | null; map_name: string | null; map_deep_at: string | null }>
        Relationships: []
      }
      ad_store_settings: {
        Row: { store_id: string; cost_rate: number; updated_by: string | null; updated_at: string }
        Insert: { store_id: string; cost_rate?: number; updated_by?: string | null; updated_at?: string }
        Update: Partial<{ store_id: string; cost_rate: number; updated_by: string | null; updated_at: string }>
        Relationships: []
      }
      weather_daily: {
        Row: { date: string; precip_mm: number; tmax: number | null; tmin: number | null; synced_at: string }
        Insert: { date: string; precip_mm?: number; tmax?: number | null; tmin?: number | null; synced_at?: string }
        Update: Partial<{ date: string; precip_mm: number; tmax: number | null; tmin: number | null; synced_at: string }>
        Relationships: []
      }
      ad_special_days: {
        Row: { store_id: string; date: string; note: string; created_by: string | null; created_at: string }
        Insert: { store_id: string; date: string; note?: string; created_by?: string | null; created_at?: string }
        Update: Partial<{ store_id: string; date: string; note: string; created_by: string | null; created_at: string }>
        Relationships: []
      }
      ad_change_logs: {
        Row: AdChangeLog
        Insert: Omit<AdChangeLog, 'id' | 'created_at'> & { id?: string; created_at?: string }
        Update: Partial<AdChangeLog>
        Relationships: []
      }
      ad_insight_memos: {
        Row: { store_id: string; date: string; memo: string; generated_at: string }
        Insert: { store_id: string; date: string; memo: string; generated_at?: string }
        Update: Partial<{ store_id: string; date: string; memo: string; generated_at: string }>
        Relationships: []
      }
      ad_daily_posts: {
        Row: { store_id: string; date: string; post: Record<string, unknown>; generated_at: string }
        Insert: { store_id: string; date: string; post: Record<string, unknown>; generated_at?: string }
        Update: Partial<{ store_id: string; date: string; post: Record<string, unknown>; generated_at: string }>
        Relationships: []
      }
      ad_daily_post_reads: {
        Row: { store_id: string; date: string; user_id: string; read_at: string }
        Insert: { store_id: string; date: string; user_id: string; read_at?: string }
        Update: Partial<{ store_id: string; date: string; user_id: string; read_at: string }>
        Relationships: []
      }
      seeding_settings: {
        Row: SeedingSettings
        Insert: Partial<SeedingSettings> & { store_id: string }
        Update: Partial<SeedingSettings>
        Relationships: []
      }
      seeding_candidates: {
        Row: SeedingCandidate
        Insert: Partial<SeedingCandidate> & { store_id: string; ig_handle: string }
        Update: Partial<SeedingCandidate>
        Relationships: []
      }
      seeding_targets: {
        Row: SeedingTarget
        Insert: Partial<SeedingTarget> & { store_id: string; name: string; peak_start: string }
        Update: Partial<SeedingTarget>
        Relationships: []
      }
      store_feed: {
        Row: StoreFeedPost
        Insert: Partial<StoreFeedPost> & { store_id: string; kind: StoreFeedKind; author_id: string; body: string }
        Update: Partial<StoreFeedPost>
        Relationships: []
      }
      store_feed_likes: {
        Row: { post_id: string; user_id: string; created_at: string }
        Insert: { post_id: string; user_id: string }
        Update: { post_id?: string; user_id?: string }
        Relationships: []
      }
      work_tasks: {
        Row: WorkTask
        Insert: Partial<WorkTask> & { store_id: string; title: string; created_by: string }
        Update: Partial<WorkTask>
        Relationships: []
      }
      seeding_messages: {
        Row: SeedingMessage
        Insert: Partial<SeedingMessage> & { candidate_id: string; direction: 'out' | 'in'; text: string }
        Update: Partial<SeedingMessage>
        Relationships: []
      }
      recruit_rounds: {
        Row: RecruitRound
        Insert: Partial<RecruitRound> & { store_id: string }
        Update: Partial<RecruitRound>
        Relationships: []
      }
      recruit_applicants: {
        Row: RecruitApplicant
        Insert: Partial<RecruitApplicant> & { store_id: string; campaign_id: string; blog_id: string }
        Update: Partial<RecruitApplicant>
        Relationships: []
      }
      toss_webhook_events: {
        Row: { id: string; type: string; merchant_id: string | null; created_at: string | null; received_at: string; payload: Record<string, unknown> }
        Insert: { id: string; type: string; merchant_id?: string | null; created_at?: string | null; received_at?: string; payload: Record<string, unknown> }
        Update: Partial<{ id: string; type: string; merchant_id: string | null; created_at: string | null; received_at: string; payload: Record<string, unknown> }>
        Relationships: []
      }
      toss_installations: {
        Row: TossInstallation
        Insert: Omit<TossInstallation, 'installed_at' | 'removed_at' | 'merchant_name' | 'business_number'> & { merchant_name?: string | null; business_number?: string | null; installed_at?: string; removed_at?: string | null }
        Update: Partial<TossInstallation>
        Relationships: []
      }
      toss_settings: {
        Row: TossSettings
        Insert: Omit<TossSettings, 'updated_at' | 'updated_by' | 'webhook_secret'> & { webhook_secret?: string | null; updated_by?: string | null; updated_at?: string }
        Update: Partial<TossSettings>
        Relationships: []
      }
      store_toss_merchants: {
        Row: StoreTossMerchant
        Insert: Omit<StoreTossMerchant, 'updated_at' | 'updated_by' | 'merchant_name' | 'is_test' | 'prev_merchant_id' | 'prev_until'> & { merchant_name?: string | null; is_test?: boolean; updated_by?: string | null; updated_at?: string; prev_merchant_id?: string | null; prev_until?: string | null }
        Update: Partial<StoreTossMerchant>
        Relationships: []
      }
      store_ad_accounts: {
        Row: StoreAdAccount
        Insert: Omit<StoreAdAccount, 'updated_at' | 'updated_by'> & { updated_by?: string | null; updated_at?: string }
        Update: Partial<StoreAdAccount>
        Relationships: []
      }
      ad_weekly_reports: {
        Row: { id: string; store_id: string; week_start: string; report: AdStoreReportJson; generated_at: string }
        Insert: { store_id: string; week_start: string; report: AdStoreReportJson; generated_at?: string }
        Update: Partial<{ store_id: string; week_start: string; report: AdStoreReportJson; generated_at: string }>
        Relationships: []
      }
      attendance_reminders: {
        Row: { id: string; shift_id: string; user_id: string; kind: 'start' | 'end' | 'start30' | 'start10' | 'end30' | 'end10'; sent_at: string }
        Insert: { shift_id: string; user_id: string; kind: 'start' | 'end' | 'start30' | 'start10' | 'end30' | 'end10'; sent_at?: string }
        Update: Partial<{ shift_id: string; user_id: string; kind: 'start' | 'end' | 'start30' | 'start10' | 'end30' | 'end10'; sent_at: string }>
        Relationships: []
      }
      attendance_records: {
        Row: AttendanceRecord
        Insert: Omit<AttendanceRecord, 'id' | 'server_received_at' | 'flagged' | 'scheduled_at' | 'diff_minutes' | 'shift_id'> & {
          flagged?: boolean
          scheduled_at?: string | null
          diff_minutes?: number | null
          shift_id?: string | null
        }
        Update: Partial<AttendanceRecord>
        Relationships: []
      }
      payroll_entries: {
        Row: PayrollEntry
        Insert: Partial<PayrollEntry> & {
          store_id: string
          month: string
          employee_name: string
          created_by: string
        }
        Update: Partial<PayrollEntry>
        Relationships: []
      }
      weekly_reports: {
        Row: WeeklyReport
        Insert: Partial<WeeklyReport> & { store_id: string; week_start: string; created_by: string }
        Update: Partial<WeeklyReport>
        Relationships: []
      }
      schedule_shifts: {
        Row: ScheduleShift
        Insert: Partial<ScheduleShift> & {
          store_id: string
          date: string
          role: ScheduleRole
          employee_name: string
          start_time: string
          end_time: string
          created_by: string
        }
        Update: Partial<ScheduleShift>
        Relationships: []
      }
      schedule_shift_presets: {
        Row: ScheduleShiftPreset
        Insert: Partial<ScheduleShiftPreset> & {
          store_id: string
          name: string
          start_time: string
          end_time: string
          created_by: string
        }
        Update: Partial<ScheduleShiftPreset>
        Relationships: []
      }
      employees: {
        Row: Employee
        Insert: Partial<Employee> & {
          name: string
          position: ScheduleRole
          hire_date: string
          created_by: string
        }
        Update: Partial<Employee>
        Relationships: []
      }
      employee_records: {
        Row: EmployeeRecord
        Insert: Partial<EmployeeRecord> & {
          employee_id: string
          kind: EmployeeRecordKind
          body: string
          created_by: string
        }
        Update: Partial<EmployeeRecord>
        Relationships: []
      }
      performance_reviews: {
        Row: PerformanceReview
        Insert: Partial<PerformanceReview> & {
          employee_id: string
          period: string
          rubric_key: string
        }
        Update: Partial<PerformanceReview>
        Relationships: []
      }
      employee_attendance: {
        Row: EmployeeAttendance
        Insert: Partial<EmployeeAttendance> & { employee_id: string; month: string }
        Update: Partial<EmployeeAttendance>
        Relationships: []
      }
      damage_records: {
        Row: DamageRecord
        Insert: Partial<DamageRecord> & {
          store_id: string
          item_name: string
          created_by: string
        }
        Update: Partial<DamageRecord>
        Relationships: []
      }
      manager_reviews: {
        Row: ManagerReview
        Insert: Partial<ManagerReview> & { employee_id: string; period: string }
        Update: Partial<ManagerReview>
        Relationships: []
      }
      inventory_items: {
        Row: InventoryItem
        Insert: Partial<InventoryItem> & {
          store_id: string
          section: InventorySection
          name: string
          created_by: string
        }
        Update: Partial<InventoryItem>
        Relationships: []
      }
      inventory_counts: {
        Row: InventoryCount
        Insert: Partial<InventoryCount> & {
          item_id: string
          store_id: string
          date: string
          created_by: string
        }
        Update: Partial<InventoryCount>
        Relationships: []
      }
      push_subscriptions: {
        Row: PushSubscriptionRow
        Insert: Partial<PushSubscriptionRow> & {
          user_id: string
          store_id: string | null
          endpoint: string
          p256dh: string
          auth: string
        }
        Update: Partial<PushSubscriptionRow>
        Relationships: []
      }
      board_posts: {
        Row: BoardPost
        Insert: Partial<BoardPost> & {
          category: BoardCategory
          title: string
          body: string
          created_by: string
        }
        Update: Partial<Pick<BoardPost, "requester_confirmed" | "completed_at" | "title" | "body">>
        Relationships: []
      }
      board_post_followers: {
        Row: BoardPostFollower
        Insert: Partial<BoardPostFollower> & { post_id: string; user_id: string }
        Update: Partial<Pick<BoardPostFollower, "confirmed">>
        Relationships: []
      }
      board_comments: {
        Row: BoardComment
        Insert: Partial<BoardComment> & { post_id: string; body: string; created_by: string }
        Update: Partial<BoardComment>
        Relationships: []
      }
      board_attachments: {
        Row: BoardAttachment
        Insert: Partial<BoardAttachment> & {
          post_id?: string | null
          comment_id?: string | null
          storage_path: string
          file_name: string
          created_by: string
        }
        Update: Partial<BoardAttachment>
        Relationships: []
      }
      monthly_plans: {
        Row: MonthlyPlan
        Insert: Partial<MonthlyPlan> & {
          title: string
          start_date: string
          end_date: string
          created_by: string
        }
        Update: Partial<MonthlyPlan>
        Relationships: []
      }
      monthly_plan_followers: {
        Row: MonthlyPlanFollower
        Insert: Partial<MonthlyPlanFollower> & { plan_id: string; user_id: string }
        Update: Partial<Pick<MonthlyPlanFollower, "confirmed">>
        Relationships: []
      }
      monthly_plan_comments: {
        Row: MonthlyPlanComment
        Insert: Partial<MonthlyPlanComment> & { plan_id: string; created_by: string }
        Update: Partial<MonthlyPlanComment>
        Relationships: []
      }
      monthly_plan_attachments: {
        Row: MonthlyPlanAttachment
        Insert: Partial<MonthlyPlanAttachment> & {
          comment_id: string
          storage_path: string
          file_name: string
          created_by: string
        }
        Update: Partial<MonthlyPlanAttachment>
        Relationships: []
      }
      direct_messages: {
        Row: DirectMessage
        Insert: Partial<DirectMessage> & {
          sender_id: string
          recipient_id: string
          body: string
        }
        Update: Partial<Pick<DirectMessage, "read_at">>
        Relationships: []
      }
      chat_rooms: {
        Row: ChatRoom
        Insert: Partial<ChatRoom> & { name: string; created_by: string }
        Update: Partial<ChatRoom>
        Relationships: []
      }
      chat_room_members: {
        Row: ChatRoomMember
        Insert: Partial<ChatRoomMember> & { room_id: string; user_id: string }
        Update: Partial<Pick<ChatRoomMember, "last_read_at">>
        Relationships: []
      }
      chat_messages: {
        Row: ChatMessage
        Insert: Partial<ChatMessage> & { room_id: string; sender_id: string; body: string }
        Update: Partial<ChatMessage>
        Relationships: []
      }
    }
    Views: Record<string, never>
    Functions: {
      attendance_cron_token: { Args: Record<string, never>; Returns: string | null }
      delete_account_data: { Args: { target_user: string; anonymized_email: string }; Returns: string | null }
      // 셀프 온보딩 (supabase/migration_self_onboarding.sql) — 그린에만 있다
      create_my_brand: { Args: { p_brand_name: string; p_store_name: string; p_business_type?: string }; Returns: string }
      add_brand_store: { Args: { p_store_name: string }; Returns: string }
      create_brand_invite: { Args: { p_store_id: string; p_role?: string }; Returns: string }
      revoke_brand_invite: { Args: { p_code: string }; Returns: undefined }
      peek_brand_invite: { Args: { p_code: string }; Returns: { brand_name: string; store_name: string; role: string }[] }
      join_brand_with_invite: { Args: { p_code: string }; Returns: string }
      switch_my_store: { Args: { p_store_id: string }; Returns: undefined }
      remove_brand_member: { Args: { p_user_id: string }; Returns: undefined }
      list_my_brand_stores: { Args: Record<string, never>; Returns: { id: string; name: string; is_current: boolean; member_count: number }[] }
      list_my_brand_members: { Args: Record<string, never>; Returns: { id: string; name: string; email: string; role: string; store_id: string; store_name: string; is_brand_admin: boolean }[] }
      health_snapshot: { Args: Record<string, never>; Returns: Record<string, unknown> | null }
      store_ad_account_status: {
        Args: { target_store_id: string }
        Returns: { connected: boolean; monthly_budget: number | null; target_cpa: number | null; naver_customer_id: string }[]
      }
      upsert_push_subscription: {
        Args: {
          p_store_id: string | null
          p_endpoint: string
          p_p256dh: string
          p_auth: string
        }
        Returns: void
      }
      get_push_subscriptions_for_user: {
        Args: {
          p_user_id: string
        }
        Returns: PushSubscriptionRow[]
      }
      verify_brand_admin_password: {
        Args: {
          p_brand_id: string
          p_attempt: string
        }
        Returns: boolean
      }
      get_daily_closings_totals: {
        Args: {
          p_start: string
          p_end: string
        }
        Returns: { date: string; store_id: string; grand_total: number }[]
      }
      // 체험단 오늘 방문 (migration_recruit_today_visits.sql) — 매장 소속이면 직원도 읽음
      recruit_visits_between: {
        Args: {
          p_store_id: string
          p_from: string
          p_to: string
        }
        Returns: {
          id: string
          applicant_name: string | null
          blog_id: string
          visit_at: string
          visit_party: number | null
          visit_note: string | null
          visited_at: string | null
          no_show: boolean
          visit_source: string | null
          campaign_title: string | null
        }[]
      }
    }
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
