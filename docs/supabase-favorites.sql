-- =====================================================================
-- 좋아요(관심 판매자) 테이블 (BUY-003 하트, BUY-006 좋아요 탭)
-- =====================================================================
-- 앱(favoritesSupabaseService)은 이미 이 테이블을 쓰도록 되어 있었는데
-- DB에 테이블이 없어서 좋아요가 저장되지 않았다. (2026-12-09 테스트에서 발견)
--
-- - 구매자 1명이 같은 판매자를 한 번만 좋아요 (buyer_id, seller_id unique)
-- - 본인 좋아요만 조회·추가·삭제 가능 (RLS)
-- - 회원·판매자 프로필이 삭제되면 같이 삭제
--
-- 실행: Supabase 대시보드 → SQL Editor → 전체 붙여넣기 → Run (여러 번 실행해도 안전)
-- =====================================================================

create table if not exists public.favorites (
  favorite_id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references public.users (user_id) on delete cascade,
  seller_id uuid not null references public.seller_profiles (seller_id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint favorites_buyer_seller_unique unique (buyer_id, seller_id)
);

create index if not exists favorites_buyer_created_idx
  on public.favorites (buyer_id, created_at desc);

alter table public.favorites enable row level security;

drop policy if exists favorites_select_own on public.favorites;
create policy favorites_select_own on public.favorites
  for select to authenticated
  using (buyer_id = auth.uid());

drop policy if exists favorites_insert_own on public.favorites;
create policy favorites_insert_own on public.favorites
  for insert to authenticated
  with check (buyer_id = auth.uid());

drop policy if exists favorites_delete_own on public.favorites;
create policy favorites_delete_own on public.favorites
  for delete to authenticated
  using (buyer_id = auth.uid());

grant select, insert, delete on public.favorites to authenticated;

notify pgrst, 'reload schema';
