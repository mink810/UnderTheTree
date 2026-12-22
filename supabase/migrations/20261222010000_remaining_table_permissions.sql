-- =============================================================================
-- 나머지 23개 테이블 권한 축소 (remaining table permissions)
-- =============================================================================
--
-- 목적
--   PR 2(20261219000000_security_permissions.sql)에서 6개 테이블(users, notifications,
--   review_responses, user_identities, schedule_exceptions, test_connection)을 잠갔다.
--   나머지 public 테이블 23개는 여전히 anon/authenticated에 arwdDxtm
--   (insert, select, update, delete, truncate, references, trigger, maintain)이 전부
--   열려 있다. 이 마이그레이션은 이 23개 테이블의 클라이언트 역할(anon, authenticated)
--   권한을 앱이 직접 쓰는 범위와 RLS 정책 평가에 필요한 범위로 줄이고,
--   public 스키마의 기본 권한(default privileges)에서 anon/authenticated를 뺀다.
--
--   - 권한(grant/revoke)만 바꾼다. RLS 정책은 바꾸지 않는다.
--   - service_role, postgres 권한은 건드리지 않는다.
--   - RPC 함수 실행 권한은 건드리지 않는다. 앱 RPC는 전부 SECURITY DEFINER
--     (소유자 postgres)라 함수 안의 테이블 접근은 호출자의 테이블 권한과 무관하다.
--   - 범위: public 스키마만. storage, auth, realtime 등 다른 스키마는 범위 밖이다.
--
-- 적용 전제
--   - 20261222000000_disable_phone_category.sql 이후에 적용한다.
--   - 실제 DB 적용은 별도 승인 후에만 한다. (이 작업은 파일만 추가)
--   - 앱 코드 변경 없음. 앱이 테이블에 직접 하는 접근(select 조회, favorites
--     추가/삭제, reviews 작성, seller_schedules 관리, messages realtime 구독)은
--     아래 grant 범위 안에 있다.
--   - 재실행 안전: revoke all 후 grant 하는 구조라 몇 번 실행해도 결과가 같다.
--     (테이블 단위 revoke는 그 테이블의 컬럼 단위 권한도 함께 회수한다.)
--     alter default privileges 의 revoke 도 이미 없는 권한이면 아무 일도 하지 않는다.
--
-- 권한 매트릭스 (적용 전 → 적용 후)
--   적용 전: 23개 모두 anon = arwdDxtm, authenticated = arwdDxtm
--   표기: S=select, I=insert, U=update, D=delete, (컬럼)=컬럼 단위 grant, - = 없음
--
--   테이블                         | anon 전   | anon 후 | authenticated 전 | authenticated 후
--   -------------------------------+-----------+---------+------------------+---------------------------
--   conversations                  | arwdDxtm  | -       | arwdDxtm         | S
--   favorites                      | arwdDxtm  | -       | arwdDxtm         | S, D, I(buyer_id, seller_id)
--   messages                       | arwdDxtm  | -       | arwdDxtm         | S
--   product_categories             | arwdDxtm  | S       | arwdDxtm         | S
--   products                       | arwdDxtm  | S       | arwdDxtm         | S
--   reservation_history            | arwdDxtm  | -       | arwdDxtm         | S
--   reservations                   | arwdDxtm  | -       | arwdDxtm         | S
--   reviews                        | arwdDxtm  | S       | arwdDxtm         | S, I(reservation_id, buyer_id,
--                                  |           |         |                  |   seller_id, rating, tags,
--                                  |           |         |                  |   content, review_status)
--   seller_images                  | arwdDxtm  | S       | arwdDxtm         | S
--   seller_profiles                | arwdDxtm  | S       | arwdDxtm         | S
--   seller_schedules               | arwdDxtm  | S       | arwdDxtm         | S, D,
--                                  |           |         |                  |   I(seller_id, start_at, end_at,
--                                  |           |         |                  |     schedule_status),
--                                  |           |         |                  |   U(start_at, end_at,
--                                  |           |         |                  |     schedule_status, updated_at)
--   admin_users                    | arwdDxtm  | -       | arwdDxtm         | -
--   blocks                         | arwdDxtm  | -       | arwdDxtm         | -
--   identity_verification_sessions | arwdDxtm  | -       | arwdDxtm         | -
--   inquiries                      | arwdDxtm  | -       | arwdDxtm         | -
--   nickname_history               | arwdDxtm  | -       | arwdDxtm         | -
--   payments                       | arwdDxtm  | -       | arwdDxtm         | -
--   refunds                        | arwdDxtm  | -       | arwdDxtm         | -
--   reports                        | arwdDxtm  | -       | arwdDxtm         | -
--   seller_applications            | arwdDxtm  | -       | arwdDxtm         | -
--   settlement_details             | arwdDxtm  | -       | arwdDxtm         | -
--   settlements                    | arwdDxtm  | -       | arwdDxtm         | -
--   user_devices                   | arwdDxtm  | -       | arwdDxtm         | -
--
--   기본 권한(for role postgres, in schema public), anon/authenticated:
--     tables    : arwdDxtm      → 없음
--     sequences : select, update, usage → 없음
--     functions : execute       → 없음 (PUBLIC 기본 execute 도 함께 제거)
--
-- 역방향(rollback) 요약 — 필요 시 별도 마이그레이션으로 작성
--   1) 23개 테이블 권한을 초기 스키마와 같게 되돌림:
--      grant delete, insert, maintain, references, select, trigger, truncate, update
--        on table public."admin_users", public."blocks", public."conversations",
--                 public."favorites", public."identity_verification_sessions",
--                 public."inquiries", public."messages", public."nickname_history",
--                 public."payments", public."product_categories", public."products",
--                 public."refunds", public."reports", public."reservation_history",
--                 public."reservations", public."reviews", public."seller_applications",
--                 public."seller_images", public."seller_profiles",
--                 public."seller_schedules", public."settlement_details",
--                 public."settlements", public."user_devices"
--        to "anon", "authenticated";
--   2) 남은 컬럼 단위 grant 정리(테이블 단위 grant가 있으면 기능상 중복이지만
--      relacl/attacl 을 초기 상태와 같게 맞추려면 회수):
--      revoke insert ("buyer_id", "seller_id") on table public."favorites" from "authenticated";
--      revoke insert ("reservation_id", "buyer_id", "seller_id", "rating", "tags",
--                     "content", "review_status") on table public."reviews" from "authenticated";
--      revoke insert ("seller_id", "start_at", "end_at", "schedule_status")
--        on table public."seller_schedules" from "authenticated";
--      revoke update ("start_at", "end_at", "schedule_status", "updated_at")
--        on table public."seller_schedules" from "authenticated";
--   3) 기본 권한 복원:
--      alter default privileges for role "postgres" in schema public
--        grant delete, insert, maintain, references, select, trigger, truncate, update
--        on tables to "anon", "authenticated";
--      alter default privileges for role "postgres" in schema public
--        grant select, update, usage on sequences to "anon", "authenticated";
--      alter default privileges for role "postgres" in schema public
--        grant execute on functions to "anon", "authenticated";
--      alter default privileges for role "postgres" in schema public
--        grant execute on functions to public;
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. 공개 조회 테이블 (anon/authenticated select)
-- -----------------------------------------------------------------------------
-- 앱 사용: 비로그인 포함 판매자 목록/상세, 상품, 카테고리, 리뷰, 일정 조회.
-- RLS 의존:
--   - products, seller_images, seller_schedules 의 anon 정책이 seller_profiles 를
--     서브쿼리로 참조한다. 정책 서브쿼리도 호출자 권한으로 평가되므로
--     seller_profiles select 가 anon/authenticated 모두에 있어야 한다.
--   - review_responses 공개 정책(PR 2)이 reviews 를 참조한다 → reviews select 유지.
--   - products 조회가 product_categories 를 임베드한다 → product_categories select 유지.
-- 쓰기(판매자 프로필 수정, 상품·이미지 관리, 카테고리 관리)는 앱이 직접 하지 않는다.
-- 리뷰 작성과 판매자 일정 관리는 아래 3·4절에서 authenticated 에만 추가로 연다.

revoke all on table public."product_categories" from "anon";
revoke all on table public."product_categories" from "authenticated";
grant select on table public."product_categories" to "anon";
grant select on table public."product_categories" to "authenticated";

revoke all on table public."products" from "anon";
revoke all on table public."products" from "authenticated";
grant select on table public."products" to "anon";
grant select on table public."products" to "authenticated";

revoke all on table public."seller_images" from "anon";
revoke all on table public."seller_images" from "authenticated";
grant select on table public."seller_images" to "anon";
grant select on table public."seller_images" to "authenticated";

revoke all on table public."seller_profiles" from "anon";
revoke all on table public."seller_profiles" from "authenticated";
grant select on table public."seller_profiles" to "anon";
grant select on table public."seller_profiles" to "authenticated";

-- -----------------------------------------------------------------------------
-- 2. 로그인 사용자 조회 전용 테이블 (authenticated select)
-- -----------------------------------------------------------------------------
-- conversations: 대화 목록 조회. messages 정책이 conversations 를 서브쿼리로
--   참조하므로 select 유지 필수. 대화 생성은 SECURITY DEFINER RPC.
-- messages: 메시지 조회 + realtime postgres_changes 구독(구독에도 select 필요).
--   메시지 전송은 SECURITY DEFINER RPC.
-- reservations, reservation_history: 본인 예약/이력 조회. 예약 생성·상태 변경은
--   SECURITY DEFINER RPC (초기 스키마에도 reservations 쓰기 정책이 없다).

revoke all on table public."conversations" from "anon";
revoke all on table public."conversations" from "authenticated";
grant select on table public."conversations" to "authenticated";

revoke all on table public."messages" from "anon";
revoke all on table public."messages" from "authenticated";
grant select on table public."messages" to "authenticated";

revoke all on table public."reservations" from "anon";
revoke all on table public."reservations" from "authenticated";
grant select on table public."reservations" to "authenticated";

revoke all on table public."reservation_history" from "anon";
revoke all on table public."reservation_history" from "authenticated";
grant select on table public."reservation_history" to "authenticated";

-- -----------------------------------------------------------------------------
-- 3. 로그인 사용자 직접 쓰기 테이블
-- -----------------------------------------------------------------------------
-- favorites: 찜 목록 조회, 찜 추가(insert), 찜 해제(delete).
--   insert 는 buyer_id, seller_id 만 허용. favorite_id, created_at 은 기본값.
--   본인 행 여부는 기존 RLS 정책이 판단한다.

revoke all on table public."favorites" from "anon";
revoke all on table public."favorites" from "authenticated";
grant select, delete on table public."favorites" to "authenticated";
grant insert ("buyer_id", "seller_id") on table public."favorites" to "authenticated";

-- reviews: 공개 조회(1절 근거와 같음) + 구매자 리뷰 작성(insert).
--   insert 는 작성 입력 컬럼만 허용. review_id, created_at, updated_at 은 기본값.
--   update/delete 는 앱에서 하지 않는다(리뷰 숨김·신고 처리는 서버 측).

revoke all on table public."reviews" from "anon";
revoke all on table public."reviews" from "authenticated";
grant select on table public."reviews" to "anon";
grant select on table public."reviews" to "authenticated";
grant insert ("reservation_id", "buyer_id", "seller_id", "rating", "tags", "content", "review_status")
  on table public."reviews" to "authenticated";

-- -----------------------------------------------------------------------------
-- 4. seller_schedules
-- -----------------------------------------------------------------------------
-- 앱 사용: 공개 일정 조회(anon/authenticated), 판매자 본인 일정 추가·수정·삭제.
--   insert 는 seller_id, start_at, end_at, schedule_status 만 허용.
--   update 는 seller_id 를 바꿀 수 없도록 시간·상태·updated_at 만 허용.
--   본인 일정 여부는 기존 RLS 정책이 판단한다.

revoke all on table public."seller_schedules" from "anon";
revoke all on table public."seller_schedules" from "authenticated";
grant select on table public."seller_schedules" to "anon";
grant select, delete on table public."seller_schedules" to "authenticated";
grant insert ("seller_id", "start_at", "end_at", "schedule_status")
  on table public."seller_schedules" to "authenticated";
grant update ("start_at", "end_at", "schedule_status", "updated_at")
  on table public."seller_schedules" to "authenticated";

-- -----------------------------------------------------------------------------
-- 5. 클라이언트 권한 전면 회수
-- -----------------------------------------------------------------------------
-- 앱 직접 사용 없음. 관리자, 차단, 신고, 문의, 닉네임 이력, 판매자 신청,
-- 본인인증 세션, 푸시 기기, 결제·환불·정산 테이블.
-- 앱이 쓰는 경로는 전부 SECURITY DEFINER RPC 이거나 서버(service_role)다.
-- 차단/신고/문의/푸시 기기 등록/결제·정산 조회를 클라이언트에서 직접 하게 되면
-- 해당 기능 구현 PR에서 필요한 권한만 다시 grant 한다.

revoke all on table public."admin_users" from "anon";
revoke all on table public."admin_users" from "authenticated";

revoke all on table public."blocks" from "anon";
revoke all on table public."blocks" from "authenticated";

revoke all on table public."identity_verification_sessions" from "anon";
revoke all on table public."identity_verification_sessions" from "authenticated";

revoke all on table public."inquiries" from "anon";
revoke all on table public."inquiries" from "authenticated";

revoke all on table public."nickname_history" from "anon";
revoke all on table public."nickname_history" from "authenticated";

revoke all on table public."payments" from "anon";
revoke all on table public."payments" from "authenticated";

revoke all on table public."refunds" from "anon";
revoke all on table public."refunds" from "authenticated";

revoke all on table public."reports" from "anon";
revoke all on table public."reports" from "authenticated";

revoke all on table public."seller_applications" from "anon";
revoke all on table public."seller_applications" from "authenticated";

revoke all on table public."settlement_details" from "anon";
revoke all on table public."settlement_details" from "authenticated";

revoke all on table public."settlements" from "anon";
revoke all on table public."settlements" from "authenticated";

revoke all on table public."user_devices" from "anon";
revoke all on table public."user_devices" from "authenticated";

-- -----------------------------------------------------------------------------
-- 6. 기본 권한(default privileges) 축소
-- -----------------------------------------------------------------------------
-- 초기 스키마 기준, postgres 가 public 에 새로 만드는 테이블/시퀀스/함수에는
-- anon/authenticated 권한이 자동으로 붙는다. 이를 제거한다.
-- 앞으로 만드는 테이블/시퀀스/함수는 마이그레이션에서 필요한 권한을 명시적으로
-- grant 해야 한다(예: 새 RPC 는 grant execute ... to authenticated).
-- 이미 존재하는 객체의 권한은 바뀌지 않는다.
-- postgres, service_role 의 기본 권한은 그대로 둔다.
--
-- 주의 1: supabase_admin 의 기본 권한(for role supabase_admin)은 postgres 로 실행되는
--   이 마이그레이션으로 바꿀 수 없다(초기 스키마에서도 insufficient_privilege 로
--   건너뛸 수 있게 되어 있다). supabase_admin 이 만드는 객체에는 여전히
--   anon/authenticated 권한이 붙을 수 있다.
-- 주의 2: 함수의 EXECUTE 는 PostgreSQL 기본값으로 PUBLIC 에도 부여되므로,
--   anon/authenticated 기본 권한만 없애면 새 함수가 PUBLIC 경유로 여전히
--   실행 가능하다. 그래서 PUBLIC 기본 execute 도 함께 제거한다.
--   이미 존재하는 함수의 PUBLIC execute(예: 가입 전 중복 확인 RPC)는 바뀌지 않는다.

alter default privileges for role "postgres" in schema public
  revoke all on tables from "anon", "authenticated";
alter default privileges for role "postgres" in schema public
  revoke all on sequences from "anon", "authenticated";
alter default privileges for role "postgres" in schema public
  revoke all on functions from "anon", "authenticated";
alter default privileges for role "postgres" in schema public
  revoke execute on functions from public;
