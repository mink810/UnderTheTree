-- =============================================================================
-- 20261222000000_disable_phone_category.sql
--
-- 목적
--   전화데이트(PHONE) 상품 종류를 서비스에서 제외한다. 남는 종류는 커피(COFFEE)와 식사(MEAL)뿐이다.
--
-- 근거
--   정책 확정: 전화데이트는 제외하고 커피/식사만 운영한다.
--   과거 전화데이트 상품/예약 기록은 화면 표시와 정산·분쟁 대응에 계속 필요하므로
--   행은 삭제하지 않고 비활성 처리만 한다.
--
-- 변경 내용
--   1) product_categories: category_code = 'PHONE' 행을 is_active = false로 바꾼다 (삭제 안 함).
--   2) products: PHONE 카테고리에 속한 상품을 product_status = 'INACTIVE'로 바꿔
--      구매자 목록에서 내린다.
--   기존 예약(reservations), 결제(payments) 등은 건드리지 않는다.
--
-- 서버 측 신규 등록 차단
--   public.save_my_product는 신규 등록(p_product_id is null)일 때
--   "c.category_code = upper(p_category_code) and c.is_active" 조건으로 카테고리를 찾고,
--   없으면 CATEGORY_INVALID를 낸다. 따라서 이 마이그레이션으로 PHONE이 비활성되면
--   앱을 거치지 않은 RPC 호출로도 신규 전화데이트 상품을 등록할 수 없다.
--
-- 추가 변경 (검수 반영)
--   3) 카테고리 조회 정책을 using (true)로 넓힌다. 안 넓히면 과거 PHONE 상품의
--      카테고리가 null로 와서 앱이 COFFEE로 오인하고, 판매자 커피 등록 칸이 막힌다.
--      카테고리는 코드·이름 공개 메타데이터라 노출 위험이 없다.
--   4) 가드 트리거: save_my_product 수정 경로는 카테고리 is_active를 검사하지 않으므로,
--      비활성 카테고리 상품의 ACTIVE 전환을 트리거로 막는다.
--
-- Rollback (필요 시 수동 실행)
--   주의: 아래 2) 는 이 마이그레이션 전에 이미 INACTIVE였던 PHONE 상품까지 ACTIVE로 되돌린다.
--   적용 전 상태를 정확히 복구하려면 적용 전에 대상 product_id 목록을 따로 백업해 두어야 한다.
--
--   update public.product_categories
--      set is_active = true
--    where category_code = 'PHONE';
--
--   update public.products p
--      set product_status = 'ACTIVE',
--          updated_at = now()
--     from public.product_categories c
--    where c.category_id = p.category_id
--      and c.category_code = 'PHONE'
--      and p.product_status = 'INACTIVE';
--
--   drop trigger if exists products_guard_inactive_category on public.products;
--   drop function if exists public.guard_inactive_category_product();
--   drop policy if exists "Anyone can view categories" on public."product_categories";
--   create policy "Anyone can view active categories" on public."product_categories"
--     for select to "anon", "authenticated" using ((is_active = true));
-- =============================================================================

update public.product_categories
   set is_active = false
 where category_code = 'PHONE'
   and is_active;

update public.products p
   set product_status = 'INACTIVE',
       updated_at = now()
  from public.product_categories c
 where c.category_id = p.category_id
   and c.category_code = 'PHONE'
   and p.product_status <> 'INACTIVE';

-- 3) 카테고리 조회 정책 확장: 비활성 카테고리(PHONE)도 조회 가능하게 한다.
--    카테고리는 코드·이름 같은 공개 메타데이터라 노출 위험이 없고,
--    이걸 안 하면 과거 PHONE 상품 조회 시 카테고리가 null로 와서 앱이 COFFEE로 오인한다.
drop policy if exists "Anyone can view active categories" on public."product_categories";
create policy "Anyone can view categories" on public."product_categories"
  for select to "anon", "authenticated" using (true);

-- 4) 재활성화 차단 가드: 비활성 카테고리의 상품은 ACTIVE 상태로 만들 수 없다.
--    save_my_product 수정 경로는 카테고리 is_active를 검사하지 않으므로,
--    트리거로 신규 등록·수정·직접 쓰기 모두에서 막는다.
create or replace function public.guard_inactive_category_product()
returns trigger
language plpgsql
set search_path = public
as $function$
begin
  if new.product_status = 'ACTIVE' and exists (
    select 1 from public.product_categories c
    where c.category_id = new.category_id and not c.is_active
  ) then
    raise exception 'CATEGORY_INACTIVE';
  end if;
  return new;
end;
$function$;

drop trigger if exists products_guard_inactive_category on public.products;
create trigger products_guard_inactive_category
  before insert or update on public.products
  for each row execute function public.guard_inactive_category_product();
