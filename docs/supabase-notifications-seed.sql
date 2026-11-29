-- 예약 확정 후 구매자 알림 예시 (앱 INSERT 정책 없을 때 수동/백오피스용)
-- notification_type: BOOKING | PAYMENT | MESSAGE | REVIEW | SYSTEM

insert into public.notifications (
  user_id,
  notification_type,
  title,
  content,
  related_id,
  is_read
) values (
  '<users.user_id 구매자 uuid>',
  'BOOKING',
  '예약이 확정되었어요!',
  '판매자와의 데이트 예약이 확정되었어요.',
  '<reservations.reservation_id uuid>',
  false
);

-- 자동 생성은 reservations INSERT 트리거 또는 Edge Function 