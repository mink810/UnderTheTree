-- 후기 등록 RLS 수정 (한 번 실행)
--
-- 문제: 구매자가 이용 완료된 예약에 후기를 등록하면 "new row violates row-level security policy"로 막힘.
-- 기존 정책(supabase-reviews-policies.sql)은 서브쿼리 안에서 reservation_id / seller_id를
-- 테이블 이름 없이 써서 reservations 자기 자신과 비교하는 문제도 있었다.
--
-- 새 정책: 본인 예약 + 같은 판매자 + 이용 완료(COMPLETED)일 때만 등록 가능.
-- 등록 직후 앱이 방금 쓴 후기를 다시 읽으므로, 본인 후기 조회 정책도 함께 둔다.

alter table public.reviews enable row level security;

drop policy if exists "Buyers can insert own reviews" on public.reviews;
create policy "Buyers can insert own reviews"
on public.reviews
for insert
to authenticated
with check (
  reviews.buyer_id = auth.uid()
  and exists (
    select 1
    from public.reservations r
    where r.reservation_id = reviews.reservation_id
      and r.buyer_id = auth.uid()
      and r.seller_id = reviews.seller_id
      and r.reservation_status = 'COMPLETED'
  )
);

drop policy if exists "Buyers can read own reviews" on public.reviews;
create policy "Buyers can read own reviews"
on public.reviews
for select
to authenticated
using (reviews.buyer_id = auth.uid());

grant select, insert on public.reviews to authenticated;

notify pgrst, 'reload schema';
