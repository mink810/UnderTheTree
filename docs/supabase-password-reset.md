# 비밀번호 찾기 (COM-004)

## 앱 흐름

1. `/find-password` — 아이디 + 가입 이메일 → `resetPasswordForEmail`
2. 메일 링크 → `mydateapp://auth/reset-password#...`
3. `/auth/reset-password` — 새 비밀번호 저장 → 로그인

가입 확인 메일 설정: [supabase-email-confirm.md](./supabase-email-confirm.md)