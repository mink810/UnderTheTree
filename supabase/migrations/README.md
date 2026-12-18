# supabase/migrations

## 20261218000000_initial_schema.sql

- **성격**: 실제 Supabase DB의 public 스키마(+ auth.users 트리거, storage 버킷·정책,
  realtime publication)를 초기 마이그레이션으로 **고정**한 파일. 동작 변경 없음.
- **원본**: 실제 DB에서 읽기 전용 SQL로 추출한 카탈로그 덤프(2026-12-19 추출본)를
  결정적으로 전사. 덤프에 없는 객체는 넣지 않았다. 데이터 행 없음
  (storage.buckets 설정 행 1개만 있음).
- **실제 DB 적용 금지**: 이 파일을 운영/실제 DB에 적용(`supabase db push` 등)하는 일은
  PR 1 범위가 아니며 **별도 승인**이 필요하다.
- 확장 btree_gist가 public에 만드는 C 함수는 `CREATE EXTENSION`이 재생성하므로
  개별 정의하지 않는다.

## docs/supabase-*.sql 수동 조각과 대조한 결과

기준: **2026-12-16 DB·앱 코드 대조**. docs 조각은 참고 기록으로 남겨 두며,
마이그레이션에는 합치지 않았다. 실제 DB의 정답은 위 마이그레이션이다.

**실제 DB에 반영되지 않음**
- `supabase-reservation-history-trigger.sql`: `trg_reservation_history()` 함수와
  `on_reservation_status_history` 트리거 모두 실제 DB에 없다.

**docs와 실제 DB가 다름**
- 예약 직접 INSERT/UPDATE 정책(`Buyers can insert/update own reservations`):
  실제 DB의 `reservations`에는 SELECT 정책 2개만 있고, 쓰기는 RPC로만 한다.
- `create_reservation` 실행 권한: docs는 `authenticated`에 grant,
  실제 DB는 `service_role` 전용.

**구버전·대체됨**
- `supabase-auth-drop-user-trigger.sql`: 예전 가입 트리거 제거용. 단, 실제 DB에는
  트리거에 연결되지 않은 `handle_new_user()` 함수가 남아 있다(마이그레이션에 그대로 기록).
- `supabase-notifications-trigger.sql`: `trg_notify_reservation_insert` /
  `on_reservation_notify` → `notifications-events`의 `on_reservation_change_notify`로 대체.
- `supabase-reservations-policies.sql`: 직접 INSERT/UPDATE 정책 → `supabase-reservations-booking.sql`이
  drop하고 RPC로 대체.
- `supabase-reviews-policies.sql`: `Buyers can insert own reviews` → `supabase-reviews-insert-fix.sql`에서 재정의.
- `supabase-reservations-booking.sql`의 함수 → `supabase-seller-reservations.sql`에서 재정의.
- `supabase-auth-signup-trigger.sql`의 `handle_new_user_profile` →
  `supabase-signup-min-age.sql`에서 재정의.

**데이터 변경 파일(마이그레이션 아님)**
- `supabase-notifications-seed.sql`(INSERT), `supabase-users-backfill-null-profile.sql`(UPDATE),
  `supabase-notifications-events.sql` 말미 UPDATE.

**docs SQL에 정의가 없는 실제 DB 객체**
- 테이블: blocks, reports, payments, refunds, settlements, settlement_details, admin_users,
  inquiries, user_devices, review_responses, schedule_exceptions,
  identity_verification_sessions, user_identities, test_connection
  (일부는 `docs/테이블구조.md`에 이름만 나온다).
- 결제 함수 6개: begin_payment_confirm, prepare_payment, complete_payment, fail_payment,
  release_payment_hold, expire_payment_holds.
- 그 밖에 docs SQL에 정의가 없는 함수: schedule_has_payment_hold,
  check_login_id_available, check_nickname_available, check_phone_available,
  get_email_by_login_id, set_updated_at, handle_new_user.
