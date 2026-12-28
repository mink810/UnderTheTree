# 언더더트리 관리자 웹 (1단계)

앱(Expo)과 별개인 Next.js(App Router) 관리자 웹. 저장소 루트의 앱 코드와 의존성을 공유하지 않는다.

## 전제

- DB에 `supabase/migrations/20261228000000_admin_web_stage1.sql`이 적용되어 있어야 한다.
  (is_active_admin(), admin_audit_logs, 관리자 select 정책, admin_* RPC)
- 브라우저/서버 모두 **publishable 키 + 로그인 세션**만 쓴다. service_role(secret) 키는 사용하지 않는다.
- 권한 경계는 DB다. 조회는 RLS(`is_active_admin()`), 쓰기는 SECURITY DEFINER RPC 내부 검사.
  웹의 `requireAdmin()`은 화면 차단용이다.

## 실행

```bash
cd admin
cp .env.example .env.local   # 값 채우기 (커밋 금지)
npm install
npm run dev                  # http://localhost:3000
npm run build && npm start   # 프로덕션 빌드 확인
npx tsc --noEmit             # 타입 검사
```

## 관리자 계정 등록

1. 앱으로 이메일 계정을 만든다(public.users 행 생성).
2. SQL 편집기에서 `admin_users`에 등록한다(마이그레이션 상단 주석 참고).

   ```sql
   insert into public.admin_users (user_id, admin_role, is_active)
   select u.user_id, 'ADMIN', true from public.users u where u.email = 'admin@example.com';
   ```

## 화면

| 경로 | 내용 |
| --- | --- |
| `/login` | 이메일 로그인. 미로그인 접근은 모두 여기로(`proxy.ts`). |
| `/forbidden` | 로그인했지만 활성 관리자가 아닌 계정의 차단 화면. |
| `/` | 대시보드: 신청 대기, 미처리 신고, 미답변 문의 수 |
| `/applications` | 크리에이터 신청 목록·승인·거절(사유 필수) |
| `/reports` | 신고 목록·상태 변경·관리자 메모 |
| `/inquiries` | 문의 목록·답변 작성/수정 |
| `/members` | 회원 검색(닉네임·이메일), 정지/해제. 전화번호·생년월일은 조회하지 않는다. |

## 구조

- `proxy.ts`, `lib/supabase/proxy.ts`: 요청마다 세션 갱신, 미로그인 → `/login`
- `lib/supabase/server.ts`: 서버 컴포넌트/서버 액션용 클라이언트
- `lib/auth.ts`: `requireAdmin()` (admin_users 활성 여부 확인)
- `app/(admin)/actions.ts`: 서버 액션 → `supabase.rpc('admin_*')`
- `lib/errors.ts`: RPC 오류 코드 → 한국어 문구
