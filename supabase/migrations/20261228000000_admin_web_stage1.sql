-- =============================================================================
-- 관리자 웹 1단계 (admin web stage 1)
-- =============================================================================
--
-- 목적
--   저장소의 admin/ 웹앱(Next.js)이 publishable 키 + 관리자 로그인 세션만으로
--   크리에이터 신청 심사, 신고 처리, 문의 답변, 회원 정지/해제를 할 수 있게 한다.
--   service_role 키는 쓰지 않는다.
--     - 헬퍼 public.is_active_admin(): auth.uid()가 admin_users에 활성 등록됐는지.
--     - 감사 로그 테이블 public.admin_audit_logs 신설(쓰기는 아래 RPC 안에서만).
--     - 조회: authenticated에 select만 grant하고, RLS로 활성 관리자만 통과시킨다.
--     - 쓰기: 전부 SECURITY DEFINER RPC 4개(admin_*). 처리 + 감사 로그 insert가
--       한 함수(한 트랜잭션) 안에서 일어난다.
--     - 회원 정지/해제는 크리에이터 프로필(seller_profiles.approval_status)도 같이
--       정지/복원한다(규칙은 4-4 주석). 정지 계정의 앱 쓰기 차단은
--       별도 마이그레이션 20261228010000_suspended_account_guards.sql 에서 RPC 별로 한다.
--
-- 적용 전제
--   - 20261222020000_drop_test_connection.sql 이후에 적용한다.
--   - 실제 DB 적용은 별도 승인 후에만 한다. (이 작업은 파일만 추가)
--   - 앱(Expo) 코드 변경 없음. 앱이 쓰는 경로(SECURITY DEFINER RPC)는 바뀌지 않는다.
--   - 20261222010000 이후 postgres의 public 기본 권한에서 anon/authenticated/PUBLIC이
--     빠져 있으므로, 새 테이블·함수의 권한은 여기서 명시적으로 준다.
--   - users 가드 트리거(guard_users_protected_columns)는 current_user = postgres 이면
--     통과한다. 아래 RPC는 소유자 postgres의 SECURITY DEFINER 라 role/account_status
--     변경이 허용된다(seller 승인 트리거 handle_seller_application_review 도 동일).
--   - 재실행 안전: create or replace / if not exists / drop policy if exists 구조.
--
-- 기존 앱 사용자 권한에 미치는 영향
--   - anon: 변화 없음(아무것도 grant 하지 않는다).
--   - authenticated:
--       admin_users, seller_applications, reports, inquiries, admin_audit_logs 에
--       select grant 가 새로 생긴다.
--       seller_applications/reports/inquiries 에는 초기 스키마의 "본인 행" select 정책
--       (permissive)이 남아 있어, grant 만 주면 일반 사용자가 본인 신청·신고·문의를
--       직접 조회할 수 있게 된다(현재는 grant 회수로 0행). 이를 막기 위해 RESTRICTIVE
--       select 정책 using (is_active_admin()) 을 추가한다 → 일반 사용자는 계속 0행.
--       기존 정책은 삭제하지 않는다.
--       admin_users 는 본인 행 select(기존 "Admins can view own admin profile")를 그대로
--       살린다. 로그인 판정에 필요하다. 일반 사용자는 admin_users 에 본인 행이 없으므로 0행.
--       users / seller_profiles 는 기존 grant·정책 그대로 두고 관리자 select 정책만 추가.
--       (일반 사용자 범위는 넓어지지 않는다. 관리자만 전체 행을 본다.)
--   - 관리자는 users 의 모든 컬럼(phone_number, birth_date 등 포함)을 API 로 select 할 수
--     있다(authenticated 의 users select grant 가 테이블 단위라서). 관리자 웹은 해당
--     컬럼을 조회·표시하지 않는다. 컬럼 단위로 막으려면 users grant 를 컬럼 단위로 바꿔야
--     하는데 이는 앱 영향 검토가 필요해 이번 범위 밖이다.
--
-- 관리자 계정 등록 방법(주석 예시, 이 파일에서는 실행하지 않음)
--   1) 앱(또는 Supabase Auth)으로 이메일 계정을 만들어 public.users 행이 생기게 한다.
--   2) SQL 편집기(postgres)에서:
--        insert into public.admin_users (user_id, admin_role, is_active)
--        select u.user_id, 'ADMIN', true
--          from public.users u
--         where u.email = 'admin@example.com';
--      해제: update public.admin_users set is_active = false, updated_at = now()
--             where user_id = '<user uuid>';
--
-- 역방향(rollback) 요약 — 필요 시 별도 마이그레이션으로 작성
--   1) drop function public.admin_review_seller_application(uuid, boolean, text);
--      drop function public.admin_update_report(uuid, text, text);
--      drop function public.admin_answer_inquiry(uuid, text);
--      drop function public.admin_set_user_account_status(uuid, text);
--   2) drop policy "admin_users_select_admin" on public.admin_users;
--      drop policy "seller_applications_select_admin" / "seller_applications_admin_only"
--        on public.seller_applications;
--      drop policy "reports_select_admin" / "reports_admin_only" on public.reports;
--      drop policy "inquiries_select_admin" / "inquiries_admin_only" on public.inquiries;
--      drop policy "users_select_admin" on public.users;
--      drop policy "seller_profiles_select_admin" on public.seller_profiles;
--   3) revoke select on table public.admin_users, public.seller_applications,
--        public.reports, public.inquiries from authenticated;
--   4) drop table public.admin_audit_logs;   -- 감사 기록이 사라지므로 백업 후
--   5) drop function public.is_active_admin();   -- 정책·함수 삭제 후
--   주의) 함수 삭제로는 이미 바뀐 데이터가 되돌아가지 않는다. admin_set_user_account_status
--      로 정지된 크리에이터 프로필(approval_status='SUSPENDED')은 감사 로그
--      detail->'seller_profile' 의 from/to 값을 보고 수동 복원한다. 예:
--        select target_id, detail->'seller_profile'
--          from public.admin_audit_logs
--         where action = 'USER_SUSPEND' and (detail->'seller_profile'->>'changed')::boolean;
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. 헬퍼: is_active_admin()
-- -----------------------------------------------------------------------------
-- SECURITY DEFINER 라 호출자의 admin_users 권한/RLS 와 무관하게 판정한다
-- (admin_users 정책 안에서 써도 재귀하지 않는다). 미로그인(auth.uid() null)은 false.

create or replace function public.is_active_admin()
  returns boolean
  language sql
  stable
  security definer
  set search_path to ''
as $function$
  select exists (
    select 1
      from public.admin_users a
     where a.user_id = auth.uid()
       and a.is_active = true
  );
$function$;

revoke all on function public.is_active_admin() from public, anon;
grant execute on function public.is_active_admin() to "authenticated";

-- -----------------------------------------------------------------------------
-- 2. 감사 로그: admin_audit_logs
-- -----------------------------------------------------------------------------
-- 클라이언트 insert/update/delete 정책·권한 없음. 기록은 admin_* RPC 안에서만.

create table if not exists public."admin_audit_logs" (
  "audit_id" uuid default gen_random_uuid() not null,
  "admin_user_id" uuid not null,
  "action" text not null,
  "target_table" text not null,
  "target_id" uuid,
  "detail" jsonb default '{}'::jsonb not null,
  "created_at" timestamp with time zone default now() not null,
  constraint "admin_audit_logs_pkey" primary key (audit_id),
  constraint "admin_audit_logs_admin_user_id_fkey"
    foreign key (admin_user_id) references public.users(user_id)
);

create index if not exists idx_admin_audit_logs_created_at
  on public.admin_audit_logs using btree (created_at desc);
create index if not exists idx_admin_audit_logs_target
  on public.admin_audit_logs using btree (target_table, target_id);

alter table public."admin_audit_logs" enable row level security;

revoke all on table public."admin_audit_logs" from public, anon, authenticated;
grant select on table public."admin_audit_logs" to "authenticated";

drop policy if exists "admin_audit_logs_select_admin" on public."admin_audit_logs";
create policy "admin_audit_logs_select_admin" on public."admin_audit_logs"
  for select to "authenticated"
  using ((select public.is_active_admin()));

-- -----------------------------------------------------------------------------
-- 3. 조회 권한 + RLS
-- -----------------------------------------------------------------------------
-- (select public.is_active_admin()) 형태는 쿼리당 1회만 평가되게(initplan) 하기 위함.

-- 3-1. admin_users: 본인 행(기존 정책) 또는 활성 관리자
--   결과적으로 using (user_id = auth.uid() or is_active_admin()).
revoke all on table public."admin_users" from "anon";
revoke all on table public."admin_users" from "authenticated";
grant select on table public."admin_users" to "authenticated";

drop policy if exists "admin_users_select_admin" on public."admin_users";
create policy "admin_users_select_admin" on public."admin_users"
  for select to "authenticated"
  using ((select public.is_active_admin()));
-- 기존 "Admins can view own admin profile" (user_id = auth.uid()) 유지.

-- 3-2. seller_applications
revoke all on table public."seller_applications" from "anon";
revoke all on table public."seller_applications" from "authenticated";
grant select on table public."seller_applications" to "authenticated";

drop policy if exists "seller_applications_select_admin" on public."seller_applications";
create policy "seller_applications_select_admin" on public."seller_applications"
  for select to "authenticated"
  using ((select public.is_active_admin()));

-- 기존 permissive "Users can view own applications" 가 일반 사용자에게 열리지 않도록.
drop policy if exists "seller_applications_admin_only" on public."seller_applications";
create policy "seller_applications_admin_only" on public."seller_applications"
  as restrictive
  for select to "authenticated"
  using ((select public.is_active_admin()));

-- 3-3. reports
revoke all on table public."reports" from "anon";
revoke all on table public."reports" from "authenticated";
grant select on table public."reports" to "authenticated";

drop policy if exists "reports_select_admin" on public."reports";
create policy "reports_select_admin" on public."reports"
  for select to "authenticated"
  using ((select public.is_active_admin()));

-- 기존 permissive "Users can view own reports" 차단.
drop policy if exists "reports_admin_only" on public."reports";
create policy "reports_admin_only" on public."reports"
  as restrictive
  for select to "authenticated"
  using ((select public.is_active_admin()));

-- 3-4. inquiries
revoke all on table public."inquiries" from "anon";
revoke all on table public."inquiries" from "authenticated";
grant select on table public."inquiries" to "authenticated";

drop policy if exists "inquiries_select_admin" on public."inquiries";
create policy "inquiries_select_admin" on public."inquiries"
  for select to "authenticated"
  using ((select public.is_active_admin()));

-- 기존 permissive "Users can view own inquiries" 차단.
-- (기존 insert/update 정책은 grant 가 없어 여전히 효과 없음)
drop policy if exists "inquiries_admin_only" on public."inquiries";
create policy "inquiries_admin_only" on public."inquiries"
  as restrictive
  for select to "authenticated"
  using ((select public.is_active_admin()));

-- 3-5. users: grant 는 기존(authenticated select, insert, update) 그대로. 관리자 select 정책만 추가.
--   기존 "Users can view own profile", "users_select_own" 등은 유지.
drop policy if exists "users_select_admin" on public."users";
create policy "users_select_admin" on public."users"
  for select to "authenticated"
  using ((select public.is_active_admin()));

-- 3-6. seller_profiles: grant 는 기존(anon/authenticated select) 그대로. 관리자 select 정책만 추가.
--   신청 심사 시 INACTIVE 프로필을 봐야 한다. anon 에는 적용하지 않는다.
drop policy if exists "seller_profiles_select_admin" on public."seller_profiles";
create policy "seller_profiles_select_admin" on public."seller_profiles"
  for select to "authenticated"
  using ((select public.is_active_admin()));

-- -----------------------------------------------------------------------------
-- 4. 쓰기 RPC (SECURITY DEFINER, 소유자 postgres)
-- -----------------------------------------------------------------------------
-- 오류 규약: raise exception '<CODE>' — 관리자 웹이 CODE 를 한국어 문구로 바꿔 보여준다.
--   42501 ADMIN_FORBIDDEN            활성 관리자가 아님
--   22023 INVALID_ARGUMENT / INVALID_STATUS / *_REQUIRED / *_TOO_LONG
--   P0002 *_NOT_FOUND
--   55000 *_NOT_PENDING / *_CLOSED / 상태 충돌

-- 4-1. 크리에이터 신청 심사
--   PENDING 만 심사 가능. 승인 시 트리거가 seller_profiles.approval_status='ACTIVE',
--   users.role='SELLER' 로 바꾼다. 거절은 사유 필수, 프로필은 INACTIVE 그대로.
create or replace function public.admin_review_seller_application(
  p_application_id uuid,
  p_approve boolean,
  p_rejection_reason text default null
)
  returns void
  language plpgsql
  security definer
  set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_app public.seller_applications%rowtype;
  v_reason text := nullif(btrim(coalesce(p_rejection_reason, '')), '');
  v_new_status text;
begin
  if not public.is_active_admin() then
    raise exception 'ADMIN_FORBIDDEN' using errcode = '42501';
  end if;

  if p_application_id is null or p_approve is null then
    raise exception 'INVALID_ARGUMENT' using errcode = '22023';
  end if;

  select * into v_app
    from public.seller_applications
   where application_id = p_application_id
   for update;
  if not found then
    raise exception 'APPLICATION_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_app.status::text <> 'PENDING' then
    raise exception 'APPLICATION_NOT_PENDING' using errcode = '55000';
  end if;

  if p_approve then
    if not exists (select 1 from public.seller_profiles sp where sp.user_id = v_app.user_id) then
      raise exception 'SELLER_PROFILE_NOT_FOUND' using errcode = 'P0002';
    end if;
    if not exists (
      select 1 from public.users u
       where u.user_id = v_app.user_id and u.account_status::text = 'ACTIVE'
    ) then
      raise exception 'USER_NOT_ACTIVE' using errcode = '55000';
    end if;
    v_new_status := 'APPROVED';
    v_reason := null;
  else
    if v_reason is null then
      raise exception 'REJECTION_REASON_REQUIRED' using errcode = '22023';
    end if;
    if char_length(v_reason) > 1000 then
      raise exception 'REJECTION_REASON_TOO_LONG' using errcode = '22023';
    end if;
    v_new_status := 'REJECTED';
  end if;

  update public.seller_applications
     set status = v_new_status,
         rejection_reason = v_reason,
         reviewed_at = now(),
         reviewed_by = v_uid
   where application_id = p_application_id;

  insert into public.admin_audit_logs (admin_user_id, action, target_table, target_id, detail)
  values (
    v_uid,
    case when p_approve then 'SELLER_APPLICATION_APPROVE' else 'SELLER_APPLICATION_REJECT' end,
    'seller_applications',
    p_application_id,
    jsonb_build_object(
      'applicant_user_id', v_app.user_id,
      'from_status', v_app.status,
      'to_status', v_new_status,
      'rejection_reason', v_reason
    )
  );
end;
$function$;

-- 4-2. 신고 처리: 상태 변경 + 관리자 메모
--   상태는 PENDING/PROCESSING/RESOLVED/REJECTED. 재처리(종결 → 재오픈)도 허용한다.
--   processed_at: RESOLVED/REJECTED 로 저장하면 now(), PENDING/PROCESSING 이면 null.
--   관리자 메모는 빈 문자열이면 null 로 저장(덮어쓰기).
create or replace function public.admin_update_report(
  p_report_id uuid,
  p_status text,
  p_admin_memo text default null
)
  returns void
  language plpgsql
  security definer
  set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_report public.reports%rowtype;
  v_memo text := nullif(btrim(coalesce(p_admin_memo, '')), '');
begin
  if not public.is_active_admin() then
    raise exception 'ADMIN_FORBIDDEN' using errcode = '42501';
  end if;

  if p_report_id is null then
    raise exception 'INVALID_ARGUMENT' using errcode = '22023';
  end if;
  if p_status is null or p_status not in ('PENDING', 'PROCESSING', 'RESOLVED', 'REJECTED') then
    raise exception 'INVALID_STATUS' using errcode = '22023';
  end if;
  if v_memo is not null and char_length(v_memo) > 2000 then
    raise exception 'ADMIN_MEMO_TOO_LONG' using errcode = '22023';
  end if;

  select * into v_report
    from public.reports
   where report_id = p_report_id
   for update;
  if not found then
    raise exception 'REPORT_NOT_FOUND' using errcode = 'P0002';
  end if;

  update public.reports
     set report_status = p_status,
         admin_memo = v_memo,
         processed_at = case
           when p_status in ('RESOLVED', 'REJECTED') then now()
           else null
         end
   where report_id = p_report_id;

  insert into public.admin_audit_logs (admin_user_id, action, target_table, target_id, detail)
  values (
    v_uid,
    'REPORT_UPDATE',
    'reports',
    p_report_id,
    jsonb_build_object(
      'from_status', v_report.report_status,
      'to_status', p_status,
      'memo_changed', (v_report.admin_memo is distinct from v_memo)
    )
  );
end;
$function$;

-- 4-3. 문의 답변
--   CLOSED 문의는 답변 불가. ANSWERED 문의는 답변 수정 가능.
--   inquiries.admin_id 에는 admin_users.admin_id 를 넣는다.
create or replace function public.admin_answer_inquiry(
  p_inquiry_id uuid,
  p_answer text
)
  returns void
  language plpgsql
  security definer
  set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_admin_id uuid;
  v_inquiry public.inquiries%rowtype;
  v_answer text := nullif(btrim(coalesce(p_answer, '')), '');
begin
  if not public.is_active_admin() then
    raise exception 'ADMIN_FORBIDDEN' using errcode = '42501';
  end if;

  if p_inquiry_id is null then
    raise exception 'INVALID_ARGUMENT' using errcode = '22023';
  end if;
  if v_answer is null then
    raise exception 'ANSWER_REQUIRED' using errcode = '22023';
  end if;
  if char_length(v_answer) > 5000 then
    raise exception 'ANSWER_TOO_LONG' using errcode = '22023';
  end if;

  select a.admin_id into v_admin_id
    from public.admin_users a
   where a.user_id = v_uid
     and a.is_active = true;

  select * into v_inquiry
    from public.inquiries
   where inquiry_id = p_inquiry_id
   for update;
  if not found then
    raise exception 'INQUIRY_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_inquiry.inquiry_status::text = 'CLOSED' then
    raise exception 'INQUIRY_CLOSED' using errcode = '55000';
  end if;

  update public.inquiries
     set answer_content = v_answer,
         inquiry_status = 'ANSWERED',
         admin_id = v_admin_id,
         answered_at = now(),
         updated_at = now()
   where inquiry_id = p_inquiry_id;

  insert into public.admin_audit_logs (admin_user_id, action, target_table, target_id, detail)
  values (
    v_uid,
    'INQUIRY_ANSWER',
    'inquiries',
    p_inquiry_id,
    jsonb_build_object(
      'from_status', v_inquiry.inquiry_status,
      'to_status', 'ANSWERED',
      'is_edit', (v_inquiry.answer_content is not null)
    )
  );
end;
$function$;

-- 4-4. 회원 정지/해제
--   ACTIVE <-> SUSPENDED 만. WITHDRAWN 회원, 본인, 활성 관리자 계정은 변경 불가.
--   크리에이터 프로필(seller_profiles.approval_status)도 함께 처리한다.
--   (공개 정책은 approval_status='ACTIVE'만 노출하므로, 계정만 정지하면 정지된
--    크리에이터 프로필이 팬에게 계속 노출된다.)
--     정지(SUSPENDED):
--       ACTIVE    → SUSPENDED 로 변경.
--       SUSPENDED → 그대로(이미 비노출).
--       INACTIVE  → 그대로. 아직 승인 전(심사 대기·거절)인 프로필이라 원래 비노출이고,
--                   SUSPENDED 로 바꾸면 "승인됐다가 정지된 프로필"과 구분이 사라져
--                   해제 시 복원 판단이 틀어진다. 심사 승인 RPC 는 정지 계정 승인을
--                   USER_NOT_ACTIVE 로 이미 막는다.
--     해제(ACTIVE): 승인 이력이 있는 프로필만 복원.
--       현재 SUSPENDED 이고 seller_applications 에 status='APPROVED' 행이 있을 때만
--       ACTIVE 로. 그 외(INACTIVE, 승인 이력 없는 SUSPENDED)는 그대로 둔다.
--       주의: 계정 정지 전부터 프로필만 별도로 SUSPENDED 였던 경우에도 승인 이력이
--       있으면 ACTIVE 로 복원된다(프로필 단독 정지 사유를 따로 저장하지 않으므로).
--   감사 로그 detail.seller_profile 에 프로필 변경 전/후를 남긴다(프로필 없으면 null).
create or replace function public.admin_set_user_account_status(
  p_user_id uuid,
  p_status text
)
  returns void
  language plpgsql
  security definer
  set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_user public.users%rowtype;
  v_seller_id uuid;
  v_profile_from text;
  v_profile_to text;
begin
  if not public.is_active_admin() then
    raise exception 'ADMIN_FORBIDDEN' using errcode = '42501';
  end if;

  if p_user_id is null then
    raise exception 'INVALID_ARGUMENT' using errcode = '22023';
  end if;
  if p_status is null or p_status not in ('ACTIVE', 'SUSPENDED') then
    raise exception 'INVALID_STATUS' using errcode = '22023';
  end if;
  if p_user_id = v_uid then
    raise exception 'CANNOT_CHANGE_SELF' using errcode = '55000';
  end if;
  if exists (
    select 1 from public.admin_users a
     where a.user_id = p_user_id and a.is_active = true
  ) then
    raise exception 'TARGET_IS_ADMIN' using errcode = '55000';
  end if;

  select * into v_user
    from public.users
   where user_id = p_user_id
   for update;
  if not found then
    raise exception 'USER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_user.account_status::text = 'WITHDRAWN' then
    raise exception 'USER_WITHDRAWN' using errcode = '55000';
  end if;
  if v_user.account_status::text = p_status then
    raise exception 'STATUS_UNCHANGED' using errcode = '55000';
  end if;

  update public.users
     set account_status = p_status,
         updated_at = now()
   where user_id = p_user_id;

  -- 크리에이터 프로필 동기화 (user_id unique → 최대 1행)
  select sp.seller_id, sp.approval_status::text
    into v_seller_id, v_profile_from
    from public.seller_profiles sp
   where sp.user_id = p_user_id
   for update;

  if v_seller_id is not null then
    v_profile_to := v_profile_from;

    if p_status = 'SUSPENDED' then
      if v_profile_from = 'ACTIVE' then
        v_profile_to := 'SUSPENDED';
      end if;
    else
      if v_profile_from = 'SUSPENDED' and exists (
        select 1 from public.seller_applications a
         where a.user_id = p_user_id and a.status::text = 'APPROVED'
      ) then
        v_profile_to := 'ACTIVE';
      end if;
    end if;

    if v_profile_to is distinct from v_profile_from then
      update public.seller_profiles
         set approval_status = v_profile_to,
             updated_at = now()
       where seller_id = v_seller_id;
    end if;
  end if;

  insert into public.admin_audit_logs (admin_user_id, action, target_table, target_id, detail)
  values (
    v_uid,
    case when p_status = 'SUSPENDED' then 'USER_SUSPEND' else 'USER_UNSUSPEND' end,
    'users',
    p_user_id,
    jsonb_build_object(
      'from_status', v_user.account_status,
      'to_status', p_status,
      'seller_profile', case
        when v_seller_id is null then null
        else jsonb_build_object(
          'seller_id', v_seller_id,
          'from_approval_status', v_profile_from,
          'to_approval_status', v_profile_to,
          'changed', (v_profile_to is distinct from v_profile_from)
        )
      end
    )
  );
end;
$function$;

-- -----------------------------------------------------------------------------
-- 5. RPC 실행 권한: PUBLIC/anon 회수, authenticated 만 (내부에서 관리자 검사)
-- -----------------------------------------------------------------------------

revoke all on function public.admin_review_seller_application(uuid, boolean, text) from public, anon;
grant execute on function public.admin_review_seller_application(uuid, boolean, text) to "authenticated";

revoke all on function public.admin_update_report(uuid, text, text) from public, anon;
grant execute on function public.admin_update_report(uuid, text, text) to "authenticated";

revoke all on function public.admin_answer_inquiry(uuid, text) from public, anon;
grant execute on function public.admin_answer_inquiry(uuid, text) to "authenticated";

revoke all on function public.admin_set_user_account_status(uuid, text) from public, anon;
grant execute on function public.admin_set_user_account_status(uuid, text) to "authenticated";
