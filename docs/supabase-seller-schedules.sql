-- =====================================================================
-- 판매자 일정(SELL-017) — 예약 걸린 슬롯 보호
-- =====================================================================
-- 기존 구조 (2026-12-02 확인)
--   seller_schedules: 시간만 가짐(상품 칼럼 없음), 상태 OPEN / CLOSED
--   OPEN 슬롯끼리 겹치면 ex_seller_schedule_overlap 제약으로 거부
--   RLS: 판매자 본인만 조회·등록·수정·삭제 (등록·수정은 승인된 판매자만)
--   상품은 예약할 때 정해짐 (reservations.product_id, reservations.schedule_id)
--
-- 이 파일이 추가하는 것
--   예약(PENDING / CONFIRMED / COMPLETED)이 걸린 슬롯은
--     - 삭제 불가
--     - 시간 변경 불가
--     - 다시 OPEN으로 변경 불가 (이중 예약 방지)
--   마감(CLOSED)으로 바꾸는 것은 허용
--
-- 실행: Supabase 대시보드 → SQL Editor → 전체 붙여넣기 → Run (여러 번 실행해도 안전)
-- =====================================================================

create or replace function public.guard_reserved_seller_schedule()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reserved boolean;
begin
  select exists (
    select 1 from public.reservations r
    where r.schedule_id = old.schedule_id
      and r.reservation_status in ('PENDING', 'CONFIRMED', 'COMPLETED')
  ) into v_reserved;

  if not v_reserved then
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  if tg_op = 'DELETE' then
    raise exception 'SCHEDULE_RESERVED';
  end if;

  if new.start_at is distinct from old.start_at
     or new.end_at is distinct from old.end_at
     or (new.schedule_status = 'OPEN' and old.schedule_status is distinct from 'OPEN') then
    raise exception 'SCHEDULE_RESERVED';
  end if;

  return new;
end;
$$;

revoke all on function public.guard_reserved_seller_schedule() from public, anon, authenticated;

drop trigger if exists on_seller_schedule_guard_reserved on public.seller_schedules;
create trigger on_seller_schedule_guard_reserved
  before update or delete on public.seller_schedules
  for each row execute function public.guard_reserved_seller_schedule();
