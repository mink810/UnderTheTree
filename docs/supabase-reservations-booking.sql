-- =====================================================================
-- 구매자 예약 생성·취소 (BUY-012, BUY-015) — 서버 함수로 처리
-- =====================================================================
-- 정책 (2026-12-02 결정)
--   - 순서: 결제(현재 mock) 성공 → create_reservation() 호출
--     슬롯이 이미 예약됐으면 오류 (실제 PG 연동 시 환불 처리 필요)
--   - 예약 시 가격·상품명·시간은 서버가 DB 값으로 정함 (앱이 보낸 값 안 씀)
--   - 예약되면 슬롯은 CLOSED (다른 구매자 예약 불가)
--   - 구매자가 취소하면 상태 CANCELED, 슬롯은 다시 OPEN
--     (시작 시간이 지났거나 겹치는 OPEN 슬롯이 생겼으면 CLOSED 유지)
--   - 취소 기한·환불 규칙은 결제 연동 때 정함 (지금은 시작 전이면 취소 가능)
--
-- 보안: 구매자가 reservations에 직접 넣거나 고치던 정책을 제거하고
--       아래 함수로만 생성·취소하게 함 (가격·상태 조작 방지)
--
-- 실행: Supabase 대시보드 → SQL Editor → 전체 붙여넣기 → Run (여러 번 실행해도 안전)
-- =====================================================================


-- 1) 직접 쓰기 정책 제거 (docs/supabase-reservations-policies.sql에서 만든 것)
drop policy if exists "Buyers can insert own reservations" on public.reservations;
drop policy if exists "Buyers can update own reservations" on public.reservations;


-- 2) 예약 생성
create or replace function public.create_reservation(
  p_schedule_id uuid,
  p_product_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_account_status text;
  v_schedule record;
  v_product record;
  v_seller record;
  v_reservation_id uuid;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  select u.account_status::text into v_account_status
  from public.users u where u.user_id = v_uid;
  if not found then
    raise exception 'PROFILE_NOT_FOUND';
  end if;
  if v_account_status <> 'ACTIVE' then
    raise exception 'ACCOUNT_NOT_ACTIVE';
  end if;

  -- 슬롯 잠금: 동시에 같은 슬롯을 예약하면 한 명만 성공
  select s.schedule_id, s.seller_id, s.start_at, s.end_at, s.schedule_status::text as status
    into v_schedule
  from public.seller_schedules s
  where s.schedule_id = p_schedule_id
  for update;

  if not found then
    raise exception 'SCHEDULE_NOT_FOUND';
  end if;
  if v_schedule.status <> 'OPEN' then
    raise exception 'SCHEDULE_NOT_AVAILABLE';
  end if;
  if v_schedule.start_at <= now() then
    raise exception 'SCHEDULE_PAST';
  end if;
  if exists (
    select 1 from public.reservations r
    where r.schedule_id = p_schedule_id
      and r.reservation_status in ('PENDING', 'CONFIRMED', 'COMPLETED')
  ) then
    raise exception 'SCHEDULE_NOT_AVAILABLE';
  end if;

  select sp.seller_id, sp.user_id, sp.approval_status::text as status
    into v_seller
  from public.seller_profiles sp
  where sp.seller_id = v_schedule.seller_id;

  if v_seller.status <> 'ACTIVE' then
    raise exception 'SELLER_NOT_ACTIVE';
  end if;
  if v_seller.user_id = v_uid then
    raise exception 'OWN_SCHEDULE';
  end if;

  select p.product_id, p.product_name, p.price, p.duration_minutes, p.product_status::text as status
    into v_product
  from public.products p
  where p.product_id = p_product_id
    and p.seller_id = v_schedule.seller_id;

  if not found or v_product.status <> 'ACTIVE' then
    raise exception 'PRODUCT_NOT_AVAILABLE';
  end if;

  insert into public.reservations (
    buyer_id, seller_id, product_id, schedule_id, product_name,
    start_at, end_at, duration_minutes, total_price, reservation_status
  ) values (
    v_uid, v_schedule.seller_id, v_product.product_id, v_schedule.schedule_id,
    v_product.product_name, v_schedule.start_at, v_schedule.end_at,
    v_product.duration_minutes, v_product.price, 'CONFIRMED'
  )
  returning reservation_id into v_reservation_id;

  update public.seller_schedules
     set schedule_status = 'CLOSED', updated_at = now()
   where schedule_id = v_schedule.schedule_id;

  return jsonb_build_object(
    'reservation_id', v_reservation_id,
    'total_price', v_product.price,
    'product_name', v_product.product_name,
    'start_at', v_schedule.start_at,
    'end_at', v_schedule.end_at
  );
end;
$$;


-- 3) 구매자 예약 취소
create or replace function public.cancel_my_reservation(p_reservation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_res record;
  v_reopened boolean := false;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  select r.reservation_id, r.schedule_id, r.start_at, r.reservation_status::text as status
    into v_res
  from public.reservations r
  where r.reservation_id = p_reservation_id
    and r.buyer_id = v_uid
  for update;

  if not found then
    raise exception 'RESERVATION_NOT_FOUND';
  end if;
  if v_res.status not in ('PENDING', 'CONFIRMED') then
    raise exception 'NOT_CANCELABLE';
  end if;
  if v_res.start_at <= now() then
    raise exception 'ALREADY_STARTED';
  end if;

  update public.reservations
     set reservation_status = 'CANCELED', updated_at = now()
   where reservation_id = p_reservation_id;

  -- 슬롯 다시 열기 (다른 진행 중 예약이 없을 때만, 겹치는 OPEN 슬롯이 있으면 그대로 둠)
  if v_res.schedule_id is not null and not exists (
    select 1 from public.reservations r
    where r.schedule_id = v_res.schedule_id
      and r.reservation_status in ('PENDING', 'CONFIRMED', 'COMPLETED')
  ) then
    begin
      update public.seller_schedules
         set schedule_status = 'OPEN', updated_at = now()
       where schedule_id = v_res.schedule_id
         and schedule_status = 'CLOSED';
      v_reopened := found;
    exception when exclusion_violation then
      v_reopened := false;
    end;
  end if;

  return jsonb_build_object('reservation_id', p_reservation_id, 'slot_reopened', v_reopened);
end;
$$;

revoke all on function public.create_reservation(uuid, uuid) from public, anon;
revoke all on function public.cancel_my_reservation(uuid) from public, anon;
grant execute on function public.create_reservation(uuid, uuid) to authenticated;
grant execute on function public.cancel_my_reservation(uuid) to authenticated;


-- 4) API 함수 목록 새로고침 (함수가 안 보이면 이 줄만 다시 실행해도 됨)
notify pgrst, 'reload schema';
