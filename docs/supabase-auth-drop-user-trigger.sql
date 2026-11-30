-- ⚠️ 더 이상 권장하지 않음: 대신 docs/supabase-auth-signup-trigger.sql 을 실행하세요.
--    (가입과 users 행 생성을 한 트랜잭션으로 묶어 반쪽 계정을 막는 트리거)
--    아래 스크립트는 on_auth_user_created_profile 트리거는 지우지 않습니다.

-- 가입 실패: null value in column "birth_date" of relation "users"
-- 원인: auth.users INSERT 트리거가 public.users에 birth_date 없이 넣음
--
-- 이 앱은 signUp 직후 클라이언트에서 public.users insert (생년월일·휴대폰 포함).
-- 트리거로 users 행을 만들지 않도록 제거하는 것을 권장합니다.

-- 1) 트리거 이름 확인 (없으면 0 rows)
select
  t.tgname as trigger_name,
  pg_get_triggerdef(t.oid) as definition
from pg_trigger t
join pg_class c on c.oid = t.tgrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'auth'
  and c.relname = 'users'
  and not t.tgisinternal;

-- 2) 자주 쓰는 이름 (Supabase 템플릿). 없으면 1) 결과의 이름으로 바꿔 실행
drop trigger if exists on_auth_user_created on auth.users;

-- 함수 이름도 DB마다 다름 — handle_new_user 등
drop function if exists public.handle_new_user() cascade;
drop function if exists public.on_auth_user_created() cascade;

-- 3) RLS (클라이언트 insert 허용) — 미적용 시
-- docs/supabase-auth-policies.sql 실행

-- 4) Auth에만 남은 실패 가입 시도 (users 없음) 정리 — 필요할 때만
-- select id, email from auth.users where id not in (select user_id from public.users);