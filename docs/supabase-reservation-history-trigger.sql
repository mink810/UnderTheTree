-- reservations INSERT/UPDATE 시 reservation_history 자동 기록
-- (reservation_history에는 INSERT RLS 없어도 SECURITY DEFINER 트리거가 기록)

create or replace function public.trg_reservation_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid;
begin
  actor := coalesce(auth.uid(), new.buyer_id);

  if tg_op = 'INSERT' then
    insert into public.reservation_history (
      reservation_id,
      previous_status,
      new_status,
      changed_by,
      change_reason
    ) values (
      new.reservation_id,
      null,
      new.reservation_status,
      actor,
      '예약 생성'
    );
    return new;
  end if;

  if old.reservation_status is distinct from new.reservation_status then
    insert into public.reservation_history (
      reservation_id,
      previous_status,
      new_status,
      changed_by
    ) values (
      new.reservation_id,
      old.reservation_status,
      new.reservation_status,
      actor
    );
  end if;

  return new;
end;
$$;

drop trigger if exists on_reservation_status_history on public.reservations;

create trigger on_reservation_status_history
after insert or update on public.reservations
for each row
execute function public.trg_reservation_history();