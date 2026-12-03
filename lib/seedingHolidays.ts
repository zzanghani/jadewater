// 나라별 명절·연휴(외국인 손님이 몰리는 피크) 참고표 — 시딩 일정 역산용.
// 대상 나라는 일본·대만·태국·중국(lib/seeding.ts TARGET_COUNTRIES). 다른 나라 행은 참고로 남겨두되 화면에는 대상 나라만 보인다.
// 음력 명절은 해마다 날짜가 달라 2026·2027을 적어 둔다. 매장 사정에 맞는 날은 앱에서 직접 추가한다.
export type Holiday = { key: string; country: string; name: string; start: string; end: string; note?: string };

export const HOLIDAYS: Holiday[] = [
  // 한국 (내국인 피크)
  { key: "kr-seol-2026", country: "KR", name: "설 연휴", start: "2026-02-14", end: "2026-02-18" },
  { key: "kr-chuseok-2026", country: "KR", name: "추석 연휴", start: "2026-09-24", end: "2026-09-27" },
  { key: "kr-xmas-2026", country: "KR", name: "크리스마스·연말", start: "2026-12-24", end: "2026-12-31" },
  { key: "kr-seol-2027", country: "KR", name: "설 연휴", start: "2027-02-06", end: "2027-02-09" },
  { key: "kr-chuseok-2027", country: "KR", name: "추석 연휴", start: "2027-09-14", end: "2027-09-17" },
  // 일본
  { key: "jp-newyear-2026", country: "JP", name: "연말연시(年末年始)", start: "2026-12-26", end: "2027-01-04", note: "12월 말~1월 초 한국 여행 성수기" },
  { key: "jp-golden-2026", country: "JP", name: "골든위크", start: "2026-04-29", end: "2026-05-06" },
  { key: "jp-obon-2026", country: "JP", name: "오봉(お盆)", start: "2026-08-08", end: "2026-08-16" },
  { key: "jp-silver-2026", country: "JP", name: "실버위크", start: "2026-09-19", end: "2026-09-23" },
  { key: "jp-golden-2027", country: "JP", name: "골든위크", start: "2027-04-29", end: "2027-05-05" },
  { key: "jp-obon-2027", country: "JP", name: "오봉(お盆)", start: "2027-08-07", end: "2027-08-15" },
  { key: "jp-newyear-2027", country: "JP", name: "연말연시(年末年始)", start: "2027-12-25", end: "2028-01-03" },
  // 중국
  { key: "cn-cny-2026", country: "CN", name: "춘절(春节)", start: "2026-02-15", end: "2026-02-23", note: "설 2/17" },
  { key: "cn-labor-2026", country: "CN", name: "노동절 연휴", start: "2026-05-01", end: "2026-05-05" },
  { key: "cn-national-2026", country: "CN", name: "국경절 황금연휴", start: "2026-10-01", end: "2026-10-07" },
  { key: "cn-cny-2027", country: "CN", name: "춘절(春节)", start: "2027-02-05", end: "2027-02-13", note: "설 2/6" },
  { key: "cn-labor-2027", country: "CN", name: "노동절 연휴", start: "2027-05-01", end: "2027-05-05" },
  { key: "cn-national-2027", country: "CN", name: "국경절 황금연휴", start: "2027-10-01", end: "2027-10-07" },
  // 대만
  { key: "tw-cny-2026", country: "TW", name: "춘절 연휴", start: "2026-02-14", end: "2026-02-22" },
  { key: "tw-tomb-2026", country: "TW", name: "청명절 연휴", start: "2026-04-03", end: "2026-04-06" },
  { key: "tw-dragon-2026", country: "TW", name: "단오절", start: "2026-06-19", end: "2026-06-21" },
  { key: "tw-midautumn-2026", country: "TW", name: "중추절", start: "2026-09-25", end: "2026-09-27" },
  { key: "tw-national-2026", country: "TW", name: "쌍십절", start: "2026-10-09", end: "2026-10-11" },
  { key: "tw-cny-2027", country: "TW", name: "춘절 연휴", start: "2027-02-05", end: "2027-02-14" },
  // 홍콩
  { key: "hk-cny-2026", country: "HK", name: "구정 연휴", start: "2026-02-17", end: "2026-02-19" },
  { key: "hk-easter-2026", country: "HK", name: "부활절 연휴", start: "2026-04-03", end: "2026-04-06" },
  { key: "hk-xmas-2026", country: "HK", name: "크리스마스 연휴", start: "2026-12-25", end: "2026-12-27" },
  { key: "hk-cny-2027", country: "HK", name: "구정 연휴", start: "2027-02-06", end: "2027-02-09" },
  // 미국
  { key: "us-spring-2026", country: "US", name: "봄방학 시즌", start: "2026-03-07", end: "2026-03-29" },
  { key: "us-memorial-2026", country: "US", name: "메모리얼데이 연휴", start: "2026-05-23", end: "2026-05-25" },
  { key: "us-july4-2026", country: "US", name: "독립기념일 연휴", start: "2026-07-03", end: "2026-07-05" },
  { key: "us-labor-2026", country: "US", name: "노동절 연휴", start: "2026-09-05", end: "2026-09-07" },
  { key: "us-thanksgiving-2026", country: "US", name: "추수감사절 연휴", start: "2026-11-26", end: "2026-11-29" },
  { key: "us-xmas-2026", country: "US", name: "크리스마스·연말", start: "2026-12-24", end: "2027-01-03" },
  { key: "us-spring-2027", country: "US", name: "봄방학 시즌", start: "2027-03-06", end: "2027-03-28" },
  { key: "us-thanksgiving-2027", country: "US", name: "추수감사절 연휴", start: "2027-11-25", end: "2027-11-28" },
  // 태국
  { key: "th-songkran-2026", country: "TH", name: "송크란", start: "2026-04-13", end: "2026-04-15" },
  { key: "th-newyear-2026", country: "TH", name: "연말연시", start: "2026-12-31", end: "2027-01-02" },
  { key: "th-songkran-2027", country: "TH", name: "송크란", start: "2027-04-13", end: "2027-04-15" },
  // 베트남
  { key: "vn-tet-2026", country: "VN", name: "뗏(설)", start: "2026-02-14", end: "2026-02-22" },
  { key: "vn-reunification-2026", country: "VN", name: "통일절·노동절", start: "2026-04-30", end: "2026-05-03" },
  { key: "vn-national-2026", country: "VN", name: "국경절", start: "2026-09-02", end: "2026-09-03" },
  { key: "vn-tet-2027", country: "VN", name: "뗏(설)", start: "2027-02-05", end: "2027-02-11" },
  // 싱가포르
  { key: "sg-cny-2026", country: "SG", name: "구정", start: "2026-02-17", end: "2026-02-18" },
  { key: "sg-june-2026", country: "SG", name: "6월 학교방학", start: "2026-05-30", end: "2026-06-28" },
  { key: "sg-national-2026", country: "SG", name: "내셔널데이", start: "2026-08-08", end: "2026-08-10" },
  { key: "sg-yearend-2026", country: "SG", name: "연말 학교방학", start: "2026-11-21", end: "2027-01-03" },
  // 인도네시아 · 말레이시아 (라마단 종료 후 연휴)
  { key: "id-eid-2026", country: "ID", name: "르바란(이드)", start: "2026-03-19", end: "2026-03-25" },
  { key: "my-raya-2026", country: "MY", name: "하리라야", start: "2026-03-20", end: "2026-03-22" },
  { key: "id-eid-2027", country: "ID", name: "르바란(이드)", start: "2027-03-08", end: "2027-03-14" },
  // 필리핀 · 호주 · 영국 (연말·여름)
  { key: "ph-xmas-2026", country: "PH", name: "크리스마스 시즌", start: "2026-12-16", end: "2027-01-01" },
  { key: "au-summer-2026", country: "AU", name: "여름방학·연말", start: "2026-12-12", end: "2027-01-31" },
  { key: "gb-xmas-2026", country: "GB", name: "크리스마스 연휴", start: "2026-12-24", end: "2027-01-01" },
];

/** from 이후 days 안에 시작하는 연휴. countries 가 비어 있으면 전체. */
export function upcomingHolidays(countries: string[], fromYmd: string, days = 150): Holiday[] {
  const from = new Date(`${fromYmd}T00:00:00+09:00`).getTime();
  const to = from + days * 86_400_000;
  return HOLIDAYS.filter((h) => {
    const s = new Date(`${h.start}T00:00:00+09:00`).getTime();
    return s >= from - 86_400_000 && s <= to && (countries.length === 0 || countries.includes(h.country));
  }).sort((a, b) => a.start.localeCompare(b.start));
}
