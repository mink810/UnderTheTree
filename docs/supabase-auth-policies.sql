-- public.users: 회원가입·로그인용 RLS
-- Supabase 대시보드 → SQL Editor → New query → 전체 붙여넣기 → Run

alter table public.users enable row level security;

-- 가입 직후 본인 프로필 insert (authSignupService)
drop policy if exists users_insert_own on public.users;
create policy users_insert_own on public.users
  for insert
  to authenticated
  with check (user_id = auth.uid());

-- 로그인 후 본인 프로필 조회 (authLoginService)
drop policy if exists users_select_own on public.users;
create policy users_select_own on public.users
  for select
  to authenticated
  using (user_id = auth.uid());

-- (선택) 본인 프로필 수정
drop policy if exists users_update_own on public.users;
create policy users_update_own on public.users
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- 확인: policies 3개 나오면 OK
-- select * from pg_policies where tablename = 'users';