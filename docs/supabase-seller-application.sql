-- =====================================================================
-- 판매자 신청 (SELL-001~004) — DB 연동
-- =====================================================================
-- 흐름
--   1. 앱: submit_seller_application(지역, 자기소개, SNS) 호출
--      - 서버에서 검증: 로그인, 회원 상태 ACTIVE, 만 19세 이상(users.birth_date),
--        이미 판매자/심사 중/정지 여부, 입력값
--      - seller_profiles에 비공개(INACTIVE) 프로필 생성·갱신
--      - seller_applications에 PENDING 신청 추가
--   2. 관리자: Table Editor에서 seller_applications.status 변경
--      - APPROVED  → 트리거가 seller_profiles.approval_status = ACTIVE,
--                    users.role = SELLER 로 변경 (홈 판매자 목록에 노출)
--      - REJECTED  → rejection_reason에 사유 입력. 사용자는 수정 후 재신청 가능
--      - reviewed_at은 비어 있으면 자동 기록
--      - CANCELED  → 신청 취소. 사용자는 다시 신청 가능
--   3. 앱: get_my_seller_application()으로 내 최신 신청 상태 조회
--
-- 실행: Supabase 대시보드 → SQL Editor → 전체 붙여넣기 → Run (여러 번 실행해도 안전)
--       성공하면 결과 창에 "Success. No rows returned"가 나와야 함
-- =====================================================================


-- (확인 완료 2026-11-30) 상태 칼럼 허용값 — check 제약
--   users.role: BUYER, SELLER
--   seller_applications.status: PENDING, APPROVED, REJECTED, CANCELED
--   seller_profiles.approval_status: ACTIVE, SUSPENDED, INACTIVE
--   seller_profiles.gender: MALE, FEMALE, OTHER


-- 1) SNS 링크 칼럼
alter table public.seller_profiles
  add column if not exists sns_links jsonb not null default '{}'::jsonb;


-- 2) 내 최신 신청 + 신청 프로필 조회
create or replace function public.get_my_seller_application()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_app jsonb;
  v_profile jsonb;
begin
  if v_uid is null then
    return null;
  end if;

  select jsonb_build_object(
           'application_id', a.application_id,
           'status', a.status::text,
           'rejection_reason', a.rejection_reason,
           'applied_at', a.created_at,
           'reviewed_at', a.reviewed_at)
    into v_app
  from public.seller_applications a
  where a.user_id = v_uid
  order by a.created_at desc
  limit 1;

  select jsonb_build_object(
           'region', p.region,
           'introduction', p.introduction,
           'sns_links', coalesce(p.sns_links, '{}'::jsonb),
           'approval_status', p.approval_status::text)
    into v_profile
  from public.seller_profiles p
  where p.user_id = v_uid
  limit 1;

  return jsonb_build_object('application', v_app, 'profile', v_profile);
end;
$$;


-- 3) 판매자 신청 제출
create or replace function public.submit_seller_application(
  p_region text,
  p_introduction text,
  p_sns_links jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_nickname text;
  v_birth_date date;
  v_role text;
  v_account_status text;
  v_latest_status text;
  v_profile_status text;
  v_region text := trim(coalesce(p_region, ''));
  v_intro text := trim(coalesce(p_introduction, ''));
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  -- 같은 사용자의 동시 제출 방지
  perform pg_advisory_xact_lock(hashtext('seller_application:' || v_uid::text));

  select u.nickname, u.birth_date, u.role::text, u.account_status::text
    into v_nickname, v_birth_date, v_role, v_account_status
  from public.users u
  where u.user_id = v_uid;

  if not found then
    raise exception 'PROFILE_NOT_FOUND';
  end if;
  if v_account_status <> 'ACTIVE' then
    raise exception 'ACCOUNT_NOT_ACTIVE';
  end if;
  if v_role = 'SELLER' then
    raise exception 'ALREADY_SELLER';
  end if;

  -- 성인 인증(임시): 가입 생년월일 기준 만 19세 이상. 실제 본인인증 연동 시 교체
  if v_birth_date is null
     or date_part('year', age(current_date, v_birth_date)) < 19 then
    raise exception 'NOT_ADULT';
  end if;

  if v_region = '' then
    raise exception 'REGION_REQUIRED';
  end if;
  if char_length(v_intro) < 10 or char_length(v_intro) > 500 then
    raise exception 'INTRODUCTION_LENGTH';
  end if;

  select a.status::text into v_latest_status
  from public.seller_applications a
  where a.user_id = v_uid
  order by a.created_at desc
  limit 1;

  if v_latest_status in ('PENDING', 'APPROVED') then
    raise exception 'ALREADY_APPLIED';
  end if;

  select p.approval_status::text into v_profile_status
  from public.seller_profiles p
  where p.user_id = v_uid
  limit 1;

  if v_profile_status = 'SUSPENDED' then
    raise exception 'SELLER_SUSPENDED';
  end if;

  if v_profile_status is null then
    insert into public.seller_profiles (
      user_id, display_name, gender, region, introduction, sns_links, approval_status
    ) values (
      v_uid, v_nickname, 'MALE', v_region, v_intro,
      coalesce(p_sns_links, '{}'::jsonb), 'INACTIVE'
    );
  else
    update public.seller_profiles
       set display_name = v_nickname,
           region = v_region,
           introduction = v_intro,
           sns_links = coalesce(p_sns_links, '{}'::jsonb),
           approval_status = 'INACTIVE',
           updated_at = now()
     where user_id = v_uid;
  end if;

  insert into public.seller_applications (user_id, status)
  values (v_uid, 'PENDING');

  return public.get_my_seller_application();
end;
$$;

revoke all on function public.get_my_seller_application() from public, anon;
revoke all on function public.submit_seller_application(text, text, jsonb) from public, anon;
grant execute on function public.get_my_seller_application() to authenticated;
grant execute on function public.submit_seller_application(text, text, jsonb) to authenticated;


-- 4) 관리자 심사 결과 반영 트리거
create or replace function public.handle_seller_application_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status::text is distinct from old.status::text then
    if new.status::text in ('APPROVED', 'REJECTED')
       and new.reviewed_at is null then
      new.reviewed_at := now();
    end if;

    if new.status::text = 'APPROVED' then
      update public.seller_profiles
         set approval_status = 'ACTIVE', updated_at = now()
       where user_id = new.user_id;

      update public.users
         set role = 'SELLER'
       where user_id = new.user_id;
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.handle_seller_application_review() from public, anon, authenticated;

drop trigger if exists on_seller_application_reviewed on public.seller_applications;
create trigger on_seller_application_reviewed
  before update on public.seller_applications
  for each row execute function public.handle_seller_application_review();
