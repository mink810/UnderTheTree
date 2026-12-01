-- =====================================================================
-- 판매자 상품 등록·수정 (SELL-012~014) — DB 연동
-- =====================================================================
-- 규칙 (기존 앱 규칙 유지)
--   - 판매자당 상품 종류(PHONE / COFFEE / MEAL)별 1개
--   - 상품명 · 설명 필수, 가격 > 0, 이용 시간(분) > 0
--   - 판매 중 = ACTIVE, 숨김 = INACTIVE (SOLD_OUT은 앱에서 아직 사용 안 함)
--   - 등록·수정은 승인된(ACTIVE) 판매자만, 본인 상품만
--   - 삭제 기능 없음 (숨김으로 처리)
--
-- 읽기: 구매자는 기존 정책(공개 판매자의 ACTIVE 상품)대로,
--       판매자 본인은 숨긴 상품까지 전부 조회 (아래 정책 추가)
-- 쓰기: save_my_product()로만
--
-- 실행: Supabase 대시보드 → SQL Editor → 전체 붙여넣기 → Run (여러 번 실행해도 안전)
-- =====================================================================


-- 1) 판매자 본인 상품 조회 (숨김 포함)
drop policy if exists products_select_own on public.products;
create policy products_select_own
  on public.products
  for select
  to authenticated
  using (
    exists (
      select 1 from public.seller_profiles sp
      where sp.seller_id = products.seller_id
        and sp.user_id = auth.uid()
    )
  );


-- 2) 상품 등록·수정
--    p_product_id가 null이면 등록, 있으면 수정 (종류는 수정 불가)
create or replace function public.save_my_product(
  p_product_id uuid,
  p_category_code text,
  p_product_name text,
  p_description text,
  p_price integer,
  p_duration_minutes integer,
  p_is_active boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_seller_id uuid;
  v_status text;
  v_category_id uuid;
  v_existing_category uuid;
  v_name text := trim(coalesce(p_product_name, ''));
  v_desc text := trim(coalesce(p_description, ''));
  v_product_id uuid;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  select sp.seller_id, sp.approval_status::text
    into v_seller_id, v_status
  from public.seller_profiles sp
  where sp.user_id = v_uid;

  if not found then
    raise exception 'SELLER_PROFILE_NOT_FOUND';
  end if;
  if v_status <> 'ACTIVE' then
    raise exception 'SELLER_NOT_ACTIVE';
  end if;

  -- 같은 판매자의 동시 등록 방지
  perform pg_advisory_xact_lock(hashtext('seller_products:' || v_seller_id::text));

  if v_name = '' then
    raise exception 'NAME_REQUIRED';
  end if;
  if v_desc = '' then
    raise exception 'DESCRIPTION_REQUIRED';
  end if;
  if p_price is null or p_price <= 0 then
    raise exception 'PRICE_INVALID';
  end if;
  if p_duration_minutes is null or p_duration_minutes <= 0 then
    raise exception 'DURATION_INVALID';
  end if;

  if p_product_id is null then
    select c.category_id into v_category_id
    from public.product_categories c
    where c.category_code = upper(trim(coalesce(p_category_code, '')))
      and c.is_active;

    if v_category_id is null then
      raise exception 'CATEGORY_INVALID';
    end if;

    if exists (
      select 1 from public.products p
      where p.seller_id = v_seller_id and p.category_id = v_category_id
    ) then
      raise exception 'DUPLICATE_KIND';
    end if;

    insert into public.products (
      seller_id, category_id, product_name, description, price,
      duration_minutes, product_status
    ) values (
      v_seller_id, v_category_id, v_name, v_desc, p_price,
      p_duration_minutes, case when p_is_active then 'ACTIVE' else 'INACTIVE' end
    )
    returning product_id into v_product_id;
  else
    select p.category_id into v_existing_category
    from public.products p
    where p.product_id = p_product_id and p.seller_id = v_seller_id
    for update;

    if not found then
      raise exception 'PRODUCT_NOT_FOUND';
    end if;

    update public.products
       set product_name = v_name,
           description = v_desc,
           price = p_price,
           duration_minutes = p_duration_minutes,
           product_status = case when p_is_active then 'ACTIVE' else 'INACTIVE' end,
           updated_at = now()
     where product_id = p_product_id;

    v_product_id := p_product_id;
  end if;

  return (
    select jsonb_build_object(
             'product_id', p.product_id,
             'seller_id', p.seller_id,
             'category_code', c.category_code,
             'product_name', p.product_name,
             'description', p.description,
             'price', p.price,
             'duration_minutes', p.duration_minutes,
             'product_status', p.product_status,
             'created_at', p.created_at,
             'updated_at', p.updated_at)
    from public.products p
    join public.product_categories c on c.category_id = p.category_id
    where p.product_id = v_product_id
  );
end;
$$;

revoke all on function public.save_my_product(uuid, text, text, text, integer, integer, boolean) from public, anon;
grant execute on function public.save_my_product(uuid, text, text, text, integer, integer, boolean) to authenticated;
