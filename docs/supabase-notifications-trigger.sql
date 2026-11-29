-- 예약 생성 시 구매자 알림 자동 생성 (선택 실행)

create or replace function public.trg_notify_reservation_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notifications (
    user_id,
    notification_type,
    title,
    content,
    related_id
  ) values (
    new.buyer_id,
    'BOOKING',
    '예약이 확정되었어요!',
  new.product_name || ' 예약이 등록되었어요. 내역에서 확인해 주세요.',
    new.reservation_id
  );
  return new;
end;
$$;

drop trigger if exists on_reservation_notify on public.reservations;

create trigger on_reservation_notify
after insert on public.reservations
for each row
execute function public.trg_notify_reservation_insert();