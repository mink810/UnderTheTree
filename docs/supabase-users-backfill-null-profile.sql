-- public.users 에 user_id만 있고 login_id / email / phone NULL 인 경우
-- auth.users 의 이메일·user_metadata 로 채우기 (SQL Editor에서 1회)

update public.users u
set
  login_id = coalesce(
    nullif(trim(u.login_id), ''),
    nullif(trim(a.raw_user_meta_data->>'login_id'), '')
  ),
  nickname = coalesce(
    nullif(trim(u.nickname), ''),
    nullif(trim(a.raw_user_meta_data->>'nickname'), '')
  ),
  email = coalesce(
    nullif(trim(u.email), ''),
    nullif(trim(a.email), '')
  ),
  phone_number = coalesce(
    nullif(trim(u.phone_number), ''),
    nullif(regexp_replace(a.raw_user_meta_data->>'phone_number', '\D', '', 'g'), '')
  ),
  birth_date = coalesce(
    u.birth_date,
    nullif(a.raw_user_meta_data->>'birth_date', '')::date
  ),
  marketing_opt_in = coalesce(
    u.marketing_opt_in,
    coalesce((a.raw_user_meta_data->>'marketing_opt_in')::boolean, false)
  ),
  role = coalesce(nullif(trim(u.role), ''), 'BUYER'),
  account_status = coalesce(nullif(trim(u.account_status), ''), 'ACTIVE'),
  updated_at = now()
from auth.users a
where u.user_id = a.id
  and (
    u.login_id is null
    or trim(u.login_id) = ''
    or u.email is null
    or trim(u.email) = ''
  );

-- 가입 트리거가 빈 행만 만들었는지 확인
select
  t.tgname,
  pg_get_triggerdef(t.oid)
from pg_trigger t
join pg_class c on c.oid = t.tgrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'auth' and c.relname = 'users' and not t.tgisinternal;