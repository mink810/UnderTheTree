-- =====================================================================
-- 판매자 예약 관리 (SELL-019~023) + 만남 확인 · 이용 완료
-- =====================================================================
-- 정책 (2026-12-02 결정)
--   - 결제 후 예약은 PENDING(승인 대기) → 판매자가 승인하면 CONFIRMED
--     거절하면 CANCELED(사유 필수), 슬롯은 다시 OPEN
--   - 판매자 취소: 예약 날짜 3일 전까지만(한국 날짜 기준), 사유 필수, 슬롯은 CLOSED 유지
--     그 이후는 고객센터를 통해서만
--   - 이용 완료: 구매자·판매자 둘 다 "만났어요"를 누르고, 예약 종료 시간이 지나면 COMPLETED
--
-- 기본값으로 정한 것 (바꾸려면 아래 상수 부분 수정)
--   - 승인 대기 중 시작 시간이 되면 EXPIRED (판매자 무응답)
--   - "만났어요"는 시작 30분 전 ~ 종료 24시간 후까지 누를 수 있음
--   - 완료 처리는 목록을 열 때 settle_my_reservations()가 정리 (자동 실행 스케줄 없음)
--
-- 실행: Supabase 대시보드 → SQL Editor → 전체 붙여넣기 → Run (여러 번 실행해도 안전)
-- =====================================================================


-- 1) 칼럼
alter table public.reservations
  add column if not exists buyer_met_at timestamptz,
  add column if not exists seller_met_at timestamptz,
  add column if not exists canceled_by text,
  add column if not exists cancel_reason text,
  add column if not exists responded_at timestamptz;

alter table public.reservations drop constraint if exists reservations_canceled_by_check;
alter table public.reservations add constraint reservations_canceled_by_check
  check (canceled_by is null or canceled_by in ('BUYER', 'SELLER_REJECT', 'SELLER_CANCEL', 'SYSTEM'));


-- 공통: 슬롯 다시 열기 (진행 중 예약이 없고, 겹치는 OPEN 슬롯이 없을 때만)
create or replace function public.reopen_schedule_if_free(p_schedule_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_schedule_id is null or exists (
    select 1 from public.reservations r
    where r.schedule_id = p_schedule_id
      and r.reservation_status in ('PENDING', 'CONFIRMED', 'COMPLETED')
  ) then
    return false;
  end if;
  begin
    update public.seller_schedules
       set schedule_status = 'OPEN', updated_at = now()
     where schedule_id = p_schedule_id
       and schedule_status = 'CLOSED'
       and start_at > now();
    return found;
  exception when exclusion_violation then
    return false;
  end;
end;
$$;
revoke all on function public.reopen_schedule_if_free(uuid) from public, anon, authenticated;


-- 2) 예약 생성: 이제 PENDING(승인 대기)으로 생성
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
    start_at, end_at, duration_minutes, total_price, reservation_status,
    hold_expires_at
  ) values (
    v_uid, v_schedule.seller_id, v_product.product_id, v_schedule.schedule_id,
    v_product.product_name, v_schedule.start_at, v_schedule.end_at,
    v_product.duration_minutes, v_product.price, 'PENDING',
    v_schedule.start_at   -- 판매자 승인 기한 = 시작 시간
  )
  returning reservation_id into v_reservation_id;

  update public.seller_schedules
     set schedule_status = 'CLOSED', updated_at = now()
   where schedule_id = v_schedule.schedule_id;

  return jsonb_build_object(
    'reservation_id', v_reservation_id,
    'reservation_status', 'PENDING',
    'total_price', v_product.price,
    'product_name', v_product.product_name,
    'start_at', v_schedule.start_at,
    'end_at', v_schedule.end_at
  );
end;
$$;


-- 3) 구매자 취소 (승인 대기·확정 모두, 시작 전까지)
create or replace function public.cancel_my_reservation(p_reservation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_res record;
  v_reopened boolean;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  select r.reservation_id, r.schedule_id, r.start_at, r.reservation_status::text as status
    into v_res
  from public.reservations r
  where r.reservation_id = p_reservation_id and r.buyer_id = v_uid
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
     set reservation_status = 'CANCELED', canceled_by = 'BUYER', updated_at = now()
   where reservation_id = p_reservation_id;

  v_reopened := public.reopen_schedule_if_free(v_res.schedule_id);
  return jsonb_build_object('reservation_id', p_reservation_id, 'slot_reopened', v_reopened);
end;
$$;


-- 4) 판매자: 승인 / 거절
create or replace function public.respond_to_reservation(
  p_reservation_id uuid,
  p_approve boolean,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_res record;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  select r.reservation_id, r.schedule_id, r.start_at, r.reservation_status::text as status
    into v_res
  from public.reservations r
  join public.seller_profiles sp on sp.seller_id = r.seller_id
  where r.reservation_id = p_reservation_id and sp.user_id = v_uid
  for update of r;

  if not found then
    raise exception 'RESERVATION_NOT_FOUND';
  end if;
  if v_res.status <> 'PENDING' then
    raise exception 'NOT_PENDING';
  end if;
  if v_res.start_at <= now() then
    raise exception 'ALREADY_STARTED';
  end if;

  if p_approve then
    update public.reservations
       set reservation_status = 'CONFIRMED', responded_at = now(),
           hold_expires_at = null, updated_at = now()
     where reservation_id = p_reservation_id;
  else
    if v_reason is null then
      raise exception 'REASON_REQUIRED';
    end if;
    update public.reservations
       set reservation_status = 'CANCELED', canceled_by = 'SELLER_REJECT',
           cancel_reason = v_reason, responded_at = now(), updated_at = now()
     where reservation_id = p_reservation_id;
    perform public.reopen_schedule_if_free(v_res.schedule_id);
  end if;

  return jsonb_build_object('reservation_id', p_reservation_id, 'approved', p_approve);
end;
$$;


-- 5) 판매자: 확정 예약 취소 (예약 날짜 3일 전까지, 한국 날짜 기준)
create or replace function public.seller_cancel_reservation(
  p_reservation_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_res record;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_date date;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  select r.reservation_id, r.start_at, r.reservation_status::text as status
    into v_res
  from public.reservations r
  join public.seller_profiles sp on sp.seller_id = r.seller_id
  where r.reservation_id = p_reservation_id and sp.user_id = v_uid
  for update of r;

  if not found then
    raise exception 'RESERVATION_NOT_FOUND';
  end if;
  if v_res.status <> 'CONFIRMED' then
    raise exception 'NOT_CANCELABLE';
  end if;
  if v_reason is null then
    raise exception 'REASON_REQUIRED';
  end if;

  v_date := (v_res.start_at at time zone 'Asia/Seoul')::date;
  if v_today > v_date - 3 then
    raise exception 'CANCEL_DEADLINE_PASSED';
  end if;

  update public.reservations
     set reservation_status = 'CANCELED', canceled_by = 'SELLER_CANCEL',
         cancel_reason = v_reason, updated_at = now()
   where reservation_id = p_reservation_id;

  return jsonb_build_object('reservation_id', p_reservation_id);
end;
$$;


-- 6) 정리: 기한 지난 승인 대기 → EXPIRED, 둘 다 만났고 종료 시간 지난 확정 → COMPLETED
--    (호출한 사람이 구매자나 판매자인 예약만)
create or replace function public.settle_my_reservations()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_count integer := 0;
  v_n integer;
begin
  if v_uid is null then
    return 0;
  end if;

  update public.reservations r
     set reservation_status = 'EXPIRED', canceled_by = 'SYSTEM', updated_at = now()
   where r.reservation_status = 'PENDING'
     and r.start_at <= now()
     and (r.buyer_id = v_uid or exists (
       select 1 from public.seller_profiles sp
       where sp.seller_id = r.seller_id and sp.user_id = v_uid));
  get diagnostics v_n = row_count;
  v_count := v_count + v_n;

  update public.reservations r
     set reservation_status = 'COMPLETED', updated_at = now()
   where r.reservation_status = 'CONFIRMED'
     and r.buyer_met_at is not null
     and r.seller_met_at is not null
     and r.end_at <= now()
     and (r.buyer_id = v_uid or exists (
       select 1 from public.seller_profiles sp
       where sp.seller_id = r.seller_id and sp.user_id = v_uid));
  get diagnostics v_n = row_count;
  return v_count + v_n;
end;
$$;


-- 7) 만났어요 (구매자·판매자 각자)
create or replace function public.confirm_meeting(p_reservation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_res record;
  v_is_seller boolean;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  select r.reservation_id, r.buyer_id, r.start_at, r.end_at,
         r.reservation_status::text as status, sp.user_id as seller_user_id
    into v_res
  from public.reservations r
  join public.seller_profiles sp on sp.seller_id = r.seller_id
  where r.reservation_id = p_reservation_id
  for update of r;

  if not found or (v_res.buyer_id <> v_uid and v_res.seller_user_id <> v_uid) then
    raise exception 'RESERVATION_NOT_FOUND';
  end if;
  if v_res.status <> 'CONFIRMED' then
    raise exception 'NOT_CONFIRMED';
  end if;
  if now() < v_res.start_at - interval '30 minutes' then
    raise exception 'MEETING_TOO_EARLY';
  end if;
  if now() > v_res.end_at + interval '24 hours' then
    raise exception 'MEETING_WINDOW_CLOSED';
  end if;

  v_is_seller := v_res.seller_user_id = v_uid;
  if v_is_seller then
    update public.reservations set seller_met_at = coalesce(seller_met_at, now()), updated_at = now()
     where reservation_id = p_reservation_id;
  else
    update public.reservations set buyer_met_at = coalesce(buyer_met_at, now()), updated_at = now()
     where reservation_id = p_reservation_id;
  end if;

  perform public.settle_my_reservations();

  return (
    select jsonb_build_object(
      'reservation_id', r.reservation_id,
      'reservation_status', r.reservation_status,
      'buyer_met', r.buyer_met_at is not null,
      'seller_met', r.seller_met_at is not null)
    from public.reservations r where r.reservation_id = p_reservation_id
  );
end;
$$;


-- 8) 판매자 예약 목록 (구매자 닉네임 포함 — users는 본인 행만 조회 가능하므로 함수로)
create or replace function public.get_my_seller_reservations()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return '[]'::jsonb;
  end if;

  perform public.settle_my_reservations();

  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'reservation_id', r.reservation_id,
             'buyer_nickname', u.nickname,
             'product_name', r.product_name,
             'start_at', r.start_at,
             'end_at', r.end_at,
             'total_price', r.total_price,
             'reservation_status', r.reservation_status,
             'buyer_met', r.buyer_met_at is not null,
             'seller_met', r.seller_met_at is not null,
             'canceled_by', r.canceled_by,
             'cancel_reason', r.cancel_reason,
             'created_at', r.created_at)
           order by r.start_at)
    from public.reservations r
    join public.seller_profiles sp on sp.seller_id = r.seller_id
    join public.users u on u.user_id = r.buyer_id
    where sp.user_id = v_uid
  ), '[]'::jsonb);
end;
$$;


revoke all on function public.create_reservation(uuid, uuid) from public, anon;
revoke all on function public.cancel_my_reservation(uuid) from public, anon;
revoke all on function public.respond_to_reservation(uuid, boolean, text) from public, anon;
revoke all on function public.seller_cancel_reservation(uuid, text) from public, anon;
revoke all on function public.settle_my_reservations() from public, anon;
revoke all on function public.confirm_meeting(uuid) from public, anon;
revoke all on function public.get_my_seller_reservations() from public, anon;
grant execute on function public.create_reservation(uuid, uuid) to authenticated;
grant execute on function public.cancel_my_reservation(uuid) to authenticated;
grant execute on function public.respond_to_reservation(uuid, boolean, text) to authenticated;
grant execute on function public.seller_cancel_reservation(uuid, text) to authenticated;
grant execute on function public.settle_my_reservations() to authenticated;
grant execute on function public.confirm_meeting(uuid) to authenticated;
grant execute on function public.get_my_seller_reservations() to authenticated;

notify pgrst, 'reload schema';
