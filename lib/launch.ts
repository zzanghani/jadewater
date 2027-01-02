// 출시 준비 기능 스위치.
//
// 외부 자영업자용 기능(셀프 온보딩·브랜드 관리 등)은 출시 프로토타입이 완성될
// 때까지 그린(테스트)에서만 보인다. 블루(운영, Vercel production)에서는 꺼져 있어
// staging 이 main 으로 통째로 합쳐져도 기존 앱 화면은 바뀌지 않는다.
// DB 쪽 SQL(supabase/migration_self_onboarding.sql)도 그린에만 적용한다.
// 블루에 열 때는 이 값을 바꾸고 SQL 을 적용한다.
export const LAUNCH_PREVIEW = process.env.VERCEL_ENV !== "production";
