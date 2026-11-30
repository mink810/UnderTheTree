> **현재 권장 방식:** [supabase-auth-signup-trigger.sql](./supabase-auth-signup-trigger.sql) — 가입 트리거가 `public.users`의 필수값을 모두 metadata에서 채우고, 실패하면 가입 전체가 롤백됩니다. 아래 "트리거 제거" 안내는 예전 템플릿 트리거용입니다.

# 회원가입 Auth DB 오류: `current transaction is aborted…`

## 의미

Supabase가 **이메일 가입(`auth.signUp`)** 할 때 DB 트랜잭션 안에서 **먼저 실패한 SQL**이 있고, 그 뒤 명령은 전부 무시되면서 위 문구만 보이는 경우가 많습니다.

**원인의 90%:** `auth.users`에 걸린 **트리거**가 `public.users` 등에 insert/update 하다가 실패.

이 앱은 가입 성공 후 **앱에서 `public.users` insert** (`authSignupService`) 하므로, 트리거로 프로필을 또 넣는 설정과 **겹치면** 깨지기 쉽습니다.

---

## 1. 트리거 확인 (SQL Editor)

```sql
select
  t.tgname as trigger_name,
  pg_get_triggerdef(t.oid) as definition
from pg_trigger t
join pg_class c on c.oid = t.tgrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'auth'
  and c.relname = 'users'
  and not t.tgisinternal;
```

함수 본문:

```sql
select
  p.proname as function_name,
  pg_get_functiondef(p.oid) as definition
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where p.proname ilike '%user%'
  and n.nspname in ('public', 'auth', 'extensions');
```

`handle_new_user`, `on_auth_user_created` 같은 이름이 있으면 suspect.

---

## 2. 자주 나는 첫 번째 실패 (트리거 insert)

**Postgres 로그 예:** `null value in column "birth_date" of relation "users" violates not-null constraint`  
→ `auth.users` 가입 트리거가 `public.users`에 **`birth_date` 없이** insert 한 것.  
**해결:** `docs/supabase-auth-drop-user-trigger.sql` 로 트리거 제거 후 재가입.

`public.users`에 **NOT NULL** 인데 트리거가 안 채우는 컬럼 예:

| 컬럼 | 앱에서만 채움 |
|------|----------------|
| `login_id` | 가입 폼 |
| `birth_date` | 생년월일 선택 |
| `phone_number` | 휴대폰 |
| `nickname` | (metadata에 있을 수 있으나 필드명 불일치 가능) |

트리거가 `nickname`만 넣고 `birth_date`·`login_id` 없으면 → **constraint violation** → 트랜잭션 abort.

또:

- 트리거 + 앱 **둘 다** `users` insert → **duplicate PK**
- 트리거가 `security invoker` + RLS → **42501** insert 거부

---

## 3. 권장 수정 (이 앱 구조)

프로필은 **앱 insert만** 쓰려면 가입용 트리거 제거:

```sql
-- 이름은 위 1번 쿼리 결과에 맞게 바꾸세요
drop trigger if exists on_auth_user_created on auth.users;
drop trigger if exists handle_new_user on auth.users;

drop function if exists public.handle_new_user();
drop function if exists public.on_auth_user_created();
```

제거 후 앱에서 다시 가입 → 성공하면 원인은 트리거였던 것.

반드시 필요하면 트리거는 **NOT NULL 전부**를 `raw_user_meta_data`에서 맞추거나, 트리거는 제거하고 **앱 insert + `users_insert_own` RLS**만 사용.

---

## 4. 앱 쪽 (Supabase SQL)

`docs/supabase-auth-policies.sql` — authenticated 본인 `users` insert.

**Authentication → Providers → Email → Confirm email**  
개발 중 끄면 가입 직후 세션 생성 (앱 insert 가능).

---

## 5. Logs에서 “진짜” 첫 에러 보기

Dashboard **Logs → Postgres** (또는 **Database → Logs**)에서 가입 시각 전후:

- `null value in column "birth_date"`
- `duplicate key value violates unique constraint`
- `permission denied for table users`

Auth UI에 abort 메시지만 보여도 Postgres 로그에 **먼저 찍힌 한 줄**이 실제 원인입니다.