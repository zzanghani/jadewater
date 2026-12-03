-- ============================================================================
-- 시딩: 인스타그램 외 틱톡·샤오홍슈 추가 + 2차 가공 조건(기간·범위·표기) (2026-12-03)
-- migration_seeding.sql 다음에 실행. 다시 실행해도 안전하다.
-- ============================================================================

alter table public.seeding_candidates add column if not exists platform text not null default 'instagram';
alter table public.seeding_candidates drop constraint if exists seeding_candidates_platform_check;
alter table public.seeding_candidates add constraint seeding_candidates_platform_check check (platform in ('instagram', 'tiktok', 'xiaohongshu'));
-- 소개글·링크에서 찾은 다른 플랫폼 계정 {instagram?: handle, tiktok?: handle, xiaohongshu?: id, youtube?: url}
alter table public.seeding_candidates add column if not exists linked_accounts jsonb;
-- 같은 아이디가 플랫폼마다 따로 있을 수 있어 유니크를 (매장, 플랫폼, 아이디)로 넓힌다.
alter table public.seeding_candidates drop constraint if exists seeding_candidates_store_id_ig_handle_key;
create unique index if not exists seeding_candidates_store_platform_handle_uidx on public.seeding_candidates (store_id, platform, ig_handle);

alter table public.seeding_settings add column if not exists platforms text[] not null default '{instagram}';
alter table public.seeding_settings add column if not exists tiktok_hashtags text[] not null default '{}';
alter table public.seeding_settings add column if not exists xhs_keywords text[] not null default '{}';
alter table public.seeding_settings add column if not exists tiktok_sender text not null default 'official';
alter table public.seeding_settings add column if not exists xhs_sender text not null default 'official';
-- 2차 가공 조건
alter table public.seeding_settings add column if not exists secondary_use_months int not null default 6;
alter table public.seeding_settings add column if not exists secondary_use_scope text not null default 'ads';
alter table public.seeding_settings drop constraint if exists seeding_settings_secondary_use_scope_check;
alter table public.seeding_settings add constraint seeding_settings_secondary_use_scope_check check (secondary_use_scope in ('sns', 'ads'));
alter table public.seeding_settings add column if not exists secondary_use_credit boolean not null default true;
