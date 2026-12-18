-- =============================================================================
-- PR 2: 보안 권한 축소 (security permissions)
-- =============================================================================
--
-- 목적
--   초기 스키마(20261218000000_initial_schema.sql)는 실제 DB를 그대로 고정한 것이라
--   anon/authenticated에 거의 모든 테이블 권한(delete/truncate 포함)이 열려 있다.
--   이 마이그레이션은 아래 7개 테이블에 한해 클라이언트 역할(anon, authenticated)의
--   권한을 앱이 실제로 쓰는 범위로 줄이고, users의 민감 컬럼을 트리거로 보호한다.
--     - users, notifications, review_responses, user_identities,
--       schedule_exceptions, test_connection(+ test_connection_id_seq)
--   service_role 권한, 다른 테이블, RPC 함수 권한은 건드리지 않는다.
--
-- 적용 전제
--   - PR 1(20261218000000_initial_schema.sql) 이후에 적용한다.
--   - 실제 DB 적용은 별도 승인 후에만 한다. (이 PR은 파일만 추가)
--   - 앱은 users upsert에서 role/account_status를 보내지 않는 버전이어야 한다
--     (보내도 같은 값이면 통과하지만, 컬럼 보호 의도에 맞춰 앱에서 제거함).
--
-- 역방향(rollback) 요약 — 필요 시 별도 마이그레이션으로 작성
--   1) drop trigger users_guard_protected_columns on public.users;
--      drop function public.guard_users_protected_columns();
--   2) 각 테이블 권한을 초기 스키마와 같게 되돌림:
--      grant delete, insert, maintain, references, select, trigger, truncate, update
--        on table public.<users|notifications|review_responses|user_identities|
--                         schedule_exceptions|test_connection> to anon, authenticated;
--      grant select, update, usage on sequence public.test_connection_id_seq to anon, authenticated;
--      (컬럼 단위 grant는 revoke select(...)/update(...) 로 정리)
--   3) review_responses: drop policy "Anyone can view responses on visible reviews";
--      create policy "Anyone can view review responses" ... for select to anon, authenticated using (true);
--   4) schedule_exceptions: alter policy "Sellers can update own exceptions" 의 with check 제거
--      (drop 후 using 만 있는 원래 정의로 재생성).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. users
-- -----------------------------------------------------------------------------
-- 앱 사용: 본인 행 select, 가입 보정용 upsert(insert + on conflict update).
-- 모든 서버 측 쓰기(가입 트리거, 판매자 승인, 결제 고객키 발급)는
-- SECURITY DEFINER 함수(소유자 권한)로 실행된다.

revoke all on table public."users" from "anon";
revoke all on table public."users" from "authenticated";
grant select, insert, update on table public."users" to "authenticated";

-- 클라이언트(authenticated 등)가 직접 쓰는 경우의 컬럼 보호.
-- 주의: 이 함수는 SECURITY INVOKER여야 한다. current_user로 호출자를 판별하기 때문.
--   SECURITY DEFINER 함수(소유자 postgres) 안에서 실행된 쓰기는 current_user = postgres
--   이므로 그대로 통과한다(예: handle_seller_application_review의 role='SELLER',
--   prepare_payment의 toss_customer_key 발급, handle_new_user_profile의 가입 insert).
--   supabase_admin은 Supabase 내부 superuser로, 함수 소유자가 supabase_admin인 경우를
--   대비해 같이 통과시킨다(superuser는 어차피 트리거를 끌 수 있어 보안상 차이 없음).
create or replace function public.guard_users_protected_columns()
  returns trigger
  language plpgsql
  security invoker
  set search_path to ''
as $function$
begin
  if current_user in ('postgres', 'service_role', 'supabase_admin') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.role := 'BUYER';
    new.account_status := 'ACTIVE';
    new.toss_customer_key := null;
    return new;
  end if;

  -- UPDATE
  if new.user_id is distinct from old.user_id then
    raise exception 'USERS_PROTECTED_COLUMN: user_id' using errcode = '42501';
  end if;
  if new.role is distinct from old.role then
    raise exception 'USERS_PROTECTED_COLUMN: role' using errcode = '42501';
  end if;
  if new.account_status is distinct from old.account_status then
    raise exception 'USERS_PROTECTED_COLUMN: account_status' using errcode = '42501';
  end if;
  if new.birth_date is distinct from old.birth_date then
    raise exception 'USERS_PROTECTED_COLUMN: birth_date' using errcode = '42501';
  end if;
  if new.toss_customer_key is distinct from old.toss_customer_key then
    raise exception 'USERS_PROTECTED_COLUMN: toss_customer_key' using errcode = '42501';
  end if;
  if new.created_at is distinct from old.created_at then
    raise exception 'USERS_PROTECTED_COLUMN: created_at' using errcode = '42501';
  end if;

  -- 가입 보정 경로: 기존 값이 null일 때만 채우기 허용. 이미 있는 값은 변경 불가.
  if old.login_id is not null and new.login_id is distinct from old.login_id then
    raise exception 'USERS_PROTECTED_COLUMN: login_id' using errcode = '42501';
  end if;
  if old.email is not null and new.email is distinct from old.email then
    raise exception 'USERS_PROTECTED_COLUMN: email' using errcode = '42501';
  end if;
  if old.phone_number is not null and new.phone_number is distinct from old.phone_number then
    raise exception 'USERS_PROTECTED_COLUMN: phone_number' using errcode = '42501';
  end if;

  new.updated_at := now();
  return new;
end;
$function$;

-- 트리거 함수는 직접 호출할 일이 없다(트리거 실행에는 EXECUTE 권한이 필요 없음).
revoke all on function public.guard_users_protected_columns() from public, anon, authenticated;
grant execute on function public.guard_users_protected_columns() to "service_role";

drop trigger if exists users_guard_protected_columns on public."users";
create trigger users_guard_protected_columns
  before insert or update on public."users"
  for each row execute function public.guard_users_protected_columns();

-- -----------------------------------------------------------------------------
-- 2. notifications
-- -----------------------------------------------------------------------------
-- 앱 사용: 본인 알림 select, 읽음 처리(is_read, read_at) update.
-- 알림 생성은 SECURITY DEFINER 트리거 함수(trg_notify_*)가 한다.

revoke all on table public."notifications" from "anon";
revoke all on table public."notifications" from "authenticated";
grant select on table public."notifications" to "authenticated";
grant update ("is_read", "read_at") on table public."notifications" to "authenticated";

-- -----------------------------------------------------------------------------
-- 3. review_responses
-- -----------------------------------------------------------------------------
-- 앱 직접 사용 없음. 공개 조회는 연결된 리뷰가 VISIBLE일 때만.
-- (정책 안의 reviews 서브쿼리도 호출자 RLS를 받지만, VISIBLE 조건이 공개 정책과 같다.)

drop policy if exists "Anyone can view review responses" on public."review_responses";
drop policy if exists "Anyone can view responses on visible reviews" on public."review_responses";
create policy "Anyone can view responses on visible reviews" on public."review_responses"
  for select to "anon", "authenticated"
  using ((exists (
    select 1 from public.reviews r
    where r.review_id = review_responses.review_id
      and (r.review_status)::text = 'VISIBLE'::text
  )));
-- "Sellers can view own responses" 정책은 유지.

revoke all on table public."review_responses" from "anon";
revoke all on table public."review_responses" from "authenticated";
grant select on table public."review_responses" to "anon";
grant select on table public."review_responses" to "authenticated";

-- -----------------------------------------------------------------------------
-- 4. user_identities
-- -----------------------------------------------------------------------------
-- 앱 직접 사용 없음. 본인 select 정책(user_identities_select_own)은 유지하되,
-- 실명·CI/DI 해시(legal_name, ci_hash, di_hash)는 클라이언트에서 조회 불가.
-- user_id는 본인 행 필터/정책 평가용으로만 허용(본인 uuid라 노출 문제 없음).
-- 쓰기는 서버(service_role)만.

revoke all on table public."user_identities" from "anon";
revoke all on table public."user_identities" from "authenticated";
grant select ("user_id", "adult_verified", "verified_at", "identity_provider")
  on table public."user_identities" to "authenticated";

-- -----------------------------------------------------------------------------
-- 5. schedule_exceptions
-- -----------------------------------------------------------------------------
-- 앱 직접 사용 없음. 기존 select/insert/delete 정책 범위는 유지.
-- update는 WITH CHECK로 변경 후 행도 본인 소유여야 하고, seller_id 컬럼은 수정 불가.

alter policy "Sellers can update own exceptions" on public."schedule_exceptions"
  with check ((exists (
    select 1 from public.seller_profiles sp
    where sp.seller_id = schedule_exceptions.seller_id
      and sp.user_id = auth.uid()
  )));

revoke all on table public."schedule_exceptions" from "anon";
revoke all on table public."schedule_exceptions" from "authenticated";
grant select, insert, delete on table public."schedule_exceptions" to "authenticated";
grant update ("start_at", "end_at", "exception_type", "reason")
  on table public."schedule_exceptions" to "authenticated";

-- -----------------------------------------------------------------------------
-- 6. test_connection
-- -----------------------------------------------------------------------------
-- 앱의 연결 테스트 화면(TestEntryScreen, services/testConnection.ts)이 anon으로 select한다.
-- 공개 select 정책("Allow test read")과 select 권한은 테스트 진입 화면 제거 작업에서
-- 함께 없애기로 했으므로 이번에는 유지한다. 쓰기 권한만 회수한다.
-- 쓰기가 없으므로 identity 시퀀스 권한도 클라이언트에 필요 없다.

revoke all on table public."test_connection" from "anon";
revoke all on table public."test_connection" from "authenticated";
grant select on table public."test_connection" to "anon";
grant select on table public."test_connection" to "authenticated";

revoke all on sequence public."test_connection_id_seq" from "anon";
revoke all on sequence public."test_connection_id_seq" from "authenticated";
