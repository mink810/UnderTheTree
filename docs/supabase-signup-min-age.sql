-- =====================================================================
-- 회원가입 나이 제한: 만 19세 미만 가입 차단 (2026-12-09 결정)
-- =====================================================================
-- 앱(가입 화면)에서도 막지만, 앱을 거치지 않은 가입까지 막으려고
-- 가입 트리거 함수(handle_new_user_profile)에 같은 검사를 넣는다.
-- 이 파일은 docs/supabase-auth-signup-trigger.sql의 함수에 나이 검사만 더한 것.
-- 트리거 자체는 그대로라 다시 만들 필요 없음.
--
-- 이미 가입한 미성년 계정은 건드리지 않는다. 확인용:
--   select user_id, login_id, birth_date from public.users
--   where extract(year from age((now() at time zone 'Asia/Seoul')::date, birth_date)) < 19;
--
-- 실행: Supabase 대시보드 → SQL Editor → 전체 붙여넣기 → Run (여러 번 실행해도 안전)
-- =====================================================================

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

  -- 만 19세 미만 가입 차단 (한국 날짜 기준). 예외가 나면 Auth 가입 전체가 롤백된다.
  if extract(year from age((now() at time zone 'Asia/Seoul')::date, v_birth_date::date)) < 19 then
    raise exception 'UNDER_AGE';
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

revoke all on function public.handle_new_user_profile() from public, anon, authenticated;
