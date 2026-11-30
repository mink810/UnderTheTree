-- =====================================================================
-- 회원가입 시 public.users 프로필을 Auth 가입과 "같은 트랜잭션"에서 생성
-- =====================================================================
-- 목적: "반쪽 계정"(auth.users에는 있는데 public.users 행이 없는 계정) 방지.
--   - 앱은 supabase.auth.signUp(options.data = 가입 정보)만 호출
--   - 이 트리거가 raw_user_meta_data로 public.users 행을 만든다
--   - 필수값 누락·중복(아이디/닉네임/휴대폰) 등으로 insert가 실패하면
--     Auth 가입 자체가 롤백된다 → 반쪽 계정이 생기지 않음
--
-- 이전 문서(supabase-auth-drop-user-trigger.sql)는 "트리거 제거"를 권장했는데,
-- 그건 birth_date 등을 채우지 않는 템플릿 트리거 때문이었다.
-- 이 트리거는 앱이 넣는 모든 필수값을 metadata에서 채운다.
--
-- 실행: Supabase 대시보드 → SQL Editor → New query → 전체 붙여넣기 → Run
-- 여러 번 실행해도 안전 (create or replace / drop if exists)
-- =====================================================================


-- 0) 기존 가입 트리거 확인 — 다른 이름의 트리거가 또 public.users에 insert하면 충돌하니
--    결과에 아래 1)의 on_auth_user_created_profile 외 트리거가 있으면 알려주세요.
select t.tgname as trigger_name, pg_get_triggerdef(t.oid) as definition
from pg_trigger t
join pg_class c on c.oid = t.tgrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'auth' and c.relname = 'users' and not t.tgisinternal;


-- 1) 트리거 함수
create or replace function public.handle_new_user_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_login_id   text := nullif(trim(meta ->> 'login_id'), '');
  v_nickname   text := nullif(trim(meta ->> 'nickname'), '');
  v_birth_date text := nullif(trim(meta ->> 'birth_date'), '');
  v_phone      text := nullif(regexp_replace(coalesce(meta ->> 'phone_number', ''), '\D', '', 'g'), '');
begin
  -- 앱 가입 폼이 아닌 경로(대시보드에서 직접 만든 계정 등)는 프로필 없이 통과
  if v_login_id is null then
    return new;
  end if;

  if v_nickname is null or v_birth_date is null then
    raise exception 'signup profile metadata incomplete (nickname, birth_date required)';
  end if;

  insert into public.users (
    user_id, login_id, nickname, email, phone_number,
    birth_date, marketing_opt_in, role, account_status
  ) values (
    new.id,
    v_login_id,
    v_nickname,
    lower(new.email),
    v_phone,
    v_birth_date::date,
    coalesce((meta ->> 'marketing_opt_in')::boolean, false),
    'BUYER',
    'ACTIVE'
  )
  -- 다른(예전) 트리거가 먼저 불완전한 행(login_id·email 없음)을 만들었어도 여기서 완성한다.
  -- 아이디·닉네임·휴대폰 중복이면 unique 위반 → 가입 전체 롤백
  on conflict (user_id) do update set
    login_id         = excluded.login_id,
    nickname         = excluded.nickname,
    email            = excluded.email,
    phone_number     = excluded.phone_number,
    birth_date       = excluded.birth_date,
    marketing_opt_in = excluded.marketing_opt_in;

  return new;
end;
$$;

-- Auth 서비스만 실행하도록 권한 정리
revoke all on function public.handle_new_user_profile() from public, anon, authenticated;


-- 2) 트리거
drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute function public.handle_new_user_profile();


-- 2-1) 예전 가입 트리거 제거 (권장)
--      0) 결과에 on_auth_user_created_profile 외 트리거가 있으면, 그 트리거가
--      login_id·email 없이 users 행을 만들어 반쪽 계정의 원인이 된다.
--      0)에서 본 이름으로 아래를 실행하세요. (흔한 이름: on_auth_user_created)
-- drop trigger if exists on_auth_user_created on auth.users;


-- 3) (선택) 기존 반쪽 계정 확인
--    users 행이 아예 없는 계정 + login_id가 비어 있는 불완전한 행 둘 다 표시
--    가입 시 metadata가 남아 있으면 4)로 복구, 없으면 Authentication → Users에서 삭제
select u.id, u.email, u.created_at,
       u.raw_user_meta_data ->> 'login_id'   as meta_login_id,
       u.raw_user_meta_data ->> 'nickname'   as meta_nickname,
       u.raw_user_meta_data ->> 'birth_date' as meta_birth_date
from auth.users u
where not exists (
  select 1 from public.users p
  where p.user_id = u.id and nullif(trim(p.login_id), '') is not null
);


-- 4) (선택) 반쪽 계정 복구 — metadata가 완전한 계정만 public.users 행 생성
--    아이디/닉네임/휴대폰이 다른 회원과 겹치면 에러가 나니, 그 계정은 삭제 후 재가입하세요.
-- insert into public.users (
--   user_id, login_id, nickname, email, phone_number,
--   birth_date, marketing_opt_in, role, account_status
-- )
-- select u.id,
--        trim(u.raw_user_meta_data ->> 'login_id'),
--        trim(u.raw_user_meta_data ->> 'nickname'),
--        lower(u.email),
--        nullif(regexp_replace(coalesce(u.raw_user_meta_data ->> 'phone_number', ''), '\D', '', 'g'), ''),
--        (u.raw_user_meta_data ->> 'birth_date')::date,
--        coalesce((u.raw_user_meta_data ->> 'marketing_opt_in')::boolean, false),
--        'BUYER', 'ACTIVE'
-- from auth.users u
-- where not exists (
--         select 1 from public.users p
--         where p.user_id = u.id and nullif(trim(p.login_id), '') is not null)
--   and nullif(trim(u.raw_user_meta_data ->> 'login_id'), '') is not null
--   and nullif(trim(u.raw_user_meta_data ->> 'nickname'), '') is not null
--   and nullif(trim(u.raw_user_meta_data ->> 'birth_date'), '') is not null
-- on conflict (user_id) do update set
--   login_id = excluded.login_id, nickname = excluded.nickname, email = excluded.email,
--   phone_number = excluded.phone_number, birth_date = excluded.birth_date,
--   marketing_opt_in = excluded.marketing_opt_in;
