# 이메일 가입 확인 — 현재 **사용 안 함**

앱 설정: `src/constants/authConfig.ts` → `AUTH_EMAIL_CONFIRMATION_ENABLED = false`

## Supabase (필수)

**Authentication → Providers → Email**

- **Confirm email** → **비활성화(OFF)**

켜져 있으면 가입 후 세션이 없어 `public.users` 저장까지 진행되지 않습니다.

## 나중에 다시 켤 때

1. `AUTH_EMAIL_CONFIRMATION_ENABLED = true`
2. `emailRedirectTo` 및 `/auth/confirm` 플로우 복구
3. URL Configuration에 `mydateapp://auth/confirm` 추가

지금은 위 설정 없이 **Confirm email OFF** 만 맞추면