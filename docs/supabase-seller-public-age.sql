-- =====================================================================
-- 판매자 나이 공개 (만 나이만, 생년월일은 노출 안 함)
-- =====================================================================
-- 문제: 판매자 나이를 users.birth_date 조인으로 계산하는데, users는 본인 행만
--       조회 가능해서 구매자에게는 항상 0세로 보임
-- 해결: 만 나이만 돌려주는 함수
--       대상: 공개(ACTIVE) 판매자 + 내가 예약한 적 있는 판매자
--
-- 실행: Supabase 대시보드 → SQL Editor → 전체 붙여넣기 → Run (여러 번 실행해도 안전)
-- =====================================================================

create or replace function public.get_seller_ages(p_seller_ids uuid[])
returns table (seller_id uuid, age integer)
language sql
stable
security definer
set search_path = ''
as $$
  select sp.seller_id,
         date_part('year', age(current_date, u.birth_date))::integer as age
  from public.seller_profiles sp
  join public.users u on u.user_id = sp.user_id
  where sp.seller_id = any (p_seller_ids)
    and u.birth_date is not null
    and (
      sp.approval_status::text = 'ACTIVE'
      or sp.user_id = auth.uid()
      or exists (
        select 1 from public.reservations r
        where r.seller_id = sp.seller_id and r.buyer_id = auth.uid()
      )
    );
$$;

revoke all on function public.get_seller_ages(uuid[]) from public;
grant execute on function public.get_seller_ages(uuid[]) to anon, authenticated;

notify pgrst, 'reload schema';
