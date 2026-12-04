-- =====================================================================
-- 예약·대화 알림 자동 생성 (docs/supabase-notifications-trigger.sql 대체)
-- =====================================================================
-- 문제: 예약 생성 시 "예약이 확정되었어요!" 알림이 갔는데, 이제 예약은
--       승인 대기(PENDING)로 생성됨. 판매자는 알림을 하나도 못 받았음.
--
-- 알림 (notification_type 은 기존 값만 사용: BOOKING / MESSAGE / REVIEW)
--   예약 요청 (PENDING 생성)   구매자: 예약 요청을 보냈어요     판매자: 새 예약 요청이 있어요
--   승인 (→ CONFIRMED)         구매자: 예약이 확정됐어요
--   거절 (SELLER_REJECT)       구매자: 예약이 거절됐어요 (사유 포함)
--   판매자 취소 (SELLER_CANCEL) 구매자: 판매자가 예약을 취소했어요 (사유 포함)
--   구매자 취소 (BUYER)        판매자: 구매자가 예약을 취소했어요
--   만료 (→ EXPIRED)           구매자·판매자 둘 다
--   이용 완료 (→ COMPLETED)    구매자: 후기 요청(REVIEW)        판매자: 이용 완료
--   새 메시지                  받는 사람: 읽지 않은 대화 알림이 있으면 그 알림을 최신 내용으로 갱신
--                              (메시지마다 알림이 쌓이지 않게)
--   related_id 는 모두 reservation_id
--
-- 실행: Supabase 대시보드 → SQL Editor → 전체 붙여넣기 → Run (여러 번 실행해도 안전)
-- =====================================================================


-- 1) 예약 상태 변화 → 알림
create or replace function public.trg_notify_reservation_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seller_user uuid;
  v_seller_name text;
  v_buyer_name text;
  v_when text;
  v_summary text;
  v_reason text;
begin
  -- 상태가 안 바뀐 수정(만남 확인 등)은 무시
  if tg_op = 'UPDATE' and new.reservation_status = old.reservation_status then
    return new;
  end if;

  select sp.user_id, sp.display_name into v_seller_user, v_seller_name
  from public.seller_profiles sp where sp.seller_id = new.seller_id;
  select coalesce(u.nickname, '구매자') into v_buyer_name
  from public.users u where u.user_id = new.buyer_id;

  v_when := to_char(new.start_at at time zone 'Asia/Seoul', 'FMMM"월" FMDD"일" HH24:MI');
  v_summary := v_when || ' · ' || new.product_name;
  v_reason := case when new.cancel_reason is not null then ' 사유: ' || new.cancel_reason else '' end;

  if tg_op = 'INSERT' then
    if new.reservation_status::text = 'PENDING' then
      insert into public.notifications (user_id, notification_type, title, content, related_id) values
        (new.buyer_id, 'BOOKING', '예약 요청을 보냈어요',
         coalesce(v_seller_name, '판매자') || '님이 승인하면 예약이 확정돼요. ' || v_summary, new.reservation_id),
        (v_seller_user, 'BOOKING', '새 예약 요청이 있어요',
         v_buyer_name || '님 · ' || v_summary || '. 시작 시간 전까지 승인해 주세요.', new.reservation_id);
    end if;
    return new;
  end if;

  case new.reservation_status::text
    when 'CONFIRMED' then
      insert into public.notifications (user_id, notification_type, title, content, related_id) values
        (new.buyer_id, 'BOOKING', '예약이 확정됐어요',
         coalesce(v_seller_name, '판매자') || '님이 예약을 승인했어요. ' || v_summary || '. 이제 대화할 수 있어요.',
         new.reservation_id);

    when 'CANCELED' then
      if new.canceled_by = 'SELLER_REJECT' then
        insert into public.notifications (user_id, notification_type, title, content, related_id) values
          (new.buyer_id, 'BOOKING', '예약이 거절됐어요', v_summary || '.' || v_reason, new.reservation_id);
      elsif new.canceled_by = 'SELLER_CANCEL' then
        insert into public.notifications (user_id, notification_type, title, content, related_id) values
          (new.buyer_id, 'BOOKING', '판매자가 예약을 취소했어요', v_summary || '.' || v_reason, new.reservation_id);
      elsif new.canceled_by = 'BUYER' or new.canceled_by is null then
        insert into public.notifications (user_id, notification_type, title, content, related_id) values
          (v_seller_user, 'BOOKING', '구매자가 예약을 취소했어요',
           v_buyer_name || '님 · ' || v_summary, new.reservation_id);
      end if;

    when 'EXPIRED' then
      insert into public.notifications (user_id, notification_type, title, content, related_id) values
        (new.buyer_id, 'BOOKING', '예약 요청이 만료됐어요',
         '판매자가 시작 시간까지 승인하지 않았어요. ' || v_summary, new.reservation_id),
        (v_seller_user, 'BOOKING', '승인하지 않은 예약이 만료됐어요',
         v_buyer_name || '님 · ' || v_summary, new.reservation_id);

    when 'COMPLETED' then
      insert into public.notifications (user_id, notification_type, title, content, related_id) values
        (new.buyer_id, 'REVIEW', '데이트는 어떠셨나요?',
         coalesce(v_seller_name, '판매자') || '님과의 ' || new.product_name || ' 후기를 남겨 주세요.', new.reservation_id),
        (v_seller_user, 'BOOKING', '이용 완료',
         v_buyer_name || '님 · ' || v_summary || ' 예약이 이용 완료로 처리됐어요.', new.reservation_id);

    else
      null;
  end case;

  return new;
end;
$$;

drop trigger if exists on_reservation_notify on public.reservations;
drop trigger if exists on_reservation_change_notify on public.reservations;
create trigger on_reservation_change_notify
after insert or update of reservation_status on public.reservations
for each row execute function public.trg_notify_reservation_change();

-- 예전 함수 (트리거가 없으면 쓰이지 않음)
drop function if exists public.trg_notify_reservation_insert();


-- 2) 새 메시지 → 받는 사람에게 알림 (읽지 않은 대화 알림은 하나로 묶음)
create or replace function public.trg_notify_new_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conv record;
  v_recipient uuid;
  v_sender_name text;
  v_preview text;
begin
  if new.message_type <> 'TEXT' then
    return new;
  end if;

  select c.reservation_id, c.buyer_id, sp.user_id as seller_user, sp.display_name as seller_name,
         coalesce(u.nickname, '구매자') as buyer_name
    into v_conv
  from public.conversations c
  join public.seller_profiles sp on sp.seller_id = c.seller_id
  left join public.users u on u.user_id = c.buyer_id
  where c.conversation_id = new.conversation_id;

  if not found then
    return new;
  end if;

  if new.sender_id = v_conv.buyer_id then
    v_recipient := v_conv.seller_user;
    v_sender_name := v_conv.buyer_name;
  else
    v_recipient := v_conv.buyer_id;
    v_sender_name := coalesce(v_conv.seller_name, '판매자');
  end if;

  v_preview := case when char_length(new.content) > 60
                    then left(new.content, 60) || '…' else new.content end;

  update public.notifications n
     set title = v_sender_name || '님의 새 메시지',
         content = v_preview,
         created_at = now()
   where n.user_id = v_recipient
     and n.notification_type = 'MESSAGE'
     and n.related_id = v_conv.reservation_id
     and n.is_read = false;

  if not found then
    insert into public.notifications (user_id, notification_type, title, content, related_id)
    values (v_recipient, 'MESSAGE', v_sender_name || '님의 새 메시지', v_preview, v_conv.reservation_id);
  end if;

  return new;
end;
$$;

drop trigger if exists on_message_notify on public.messages;
create trigger on_message_notify
after insert on public.messages
for each row execute function public.trg_notify_new_message();


-- 3) 트리거 함수는 직접 호출 못 하게
revoke all on function public.trg_notify_reservation_change() from public, anon, authenticated;
revoke all on function public.trg_notify_new_message() from public, anon, authenticated;


-- 4) 승인 방식으로 바뀐 뒤(승인 대기로 생성된 예약) 잘못 나간 "예약이 확정되었어요!" 문구 정리
--    승인 방식 예약은 hold_expires_at = start_at 으로 생성됨. 그 전 예약은 실제로 바로 확정이라 그대로 둠
update public.notifications n
   set title = '예약 요청을 보냈어요',
       content = r.product_name || ' 예약 요청을 보냈어요. 판매자가 승인하면 확정돼요.'
  from public.reservations r
 where n.related_id = r.reservation_id
   and n.notification_type = 'BOOKING'
   and n.title = '예약이 확정되었어요!'
   and r.hold_expires_at = r.start_at;


notify pgrst, 'reload schema';
