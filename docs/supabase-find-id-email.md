# 아이디 찾기 메일 (COM-003) — Supabase 설정

## 동작

1. `/find-id`에서 가입 이메일 입력
2. 앱이 `supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } })` 호출
   - 가입된 이메일 → Supabase가 **Magic Link 템플릿** 메일 발송
   - 가입 안 된 이메일 → 메일 없음, 계정도 생성 안 됨 (화면 문구는 동일 — 가입 여부 비노출)
3. 메일 본문에 `{{ .Data.login_id }}` (가입 시 user_metadata에 저장된 아이디) 표시

Edge Function·외부 메일 API 없이 Supabase Auth 메일만 사용한다.
이 앱은 Magic Link 로그인을 쓰지 않으므로 이 템플릿을 아이디 안내 전용으로 쓴다.

## 대시보드 설정 (필수)

**Authentication → Emails → Templates → Magic Link**

Subject:

```
[My Date] 아이디 안내
```

Body (로그인 링크는 넣지 않음):

```html
<h2>아이디 안내</h2>
<p>요청하신 My Date 아이디는 아래와 같아요.</p>
<p style="font-size:20px;font-weight:bold">{{ .Data.login_id }}</p>
<p>본인이 요청하지 않았다면 이 메일은 무시해 주세요.</p>
```

템플릿을 바꾸지 않으면 기본 "Magic Link" 로그인 메일이 나가고 아이디는 안 보인다.

## 주의

- `login_id`가 user_metadata에 없는 예전 계정은 아이디가 빈칸으로 나온다.
- **기본 메일 서버 제한**: Supabase 기본 SMTP는 프로젝트 팀원 이메일로만, 시간당 소량만 발송된다.
  실제 서비스 전에는 **Authentication → Emails → SMTP Settings**에서 커스텀 SMTP(Resend, SES 등) 설정이 필요하다.
  (비밀번호 재설정 메일도 같은 제한)
