import { supabase } from '@/services/supabase';

import { isValidEmail } from '../utils/signupValidation';

export type FindIdRequestResult =
  | { ok: true; message: string }
  | { ok: false; message: string };

/**
 * COM-003 아이디 찾기 — 가입 이메일로 아이디 안내 메일 발송
 *
 * Supabase Auth의 Magic Link 메일을 "아이디 안내" 메일로 사용한다.
 * - shouldCreateUser: false → 가입되지 않은 이메일엔 발송하지 않고 계정도 만들지 않음
 * - 메일 본문은 대시보드 Magic Link 템플릿에서 {{ .Data.login_id }}로 아이디를 표시
 *   (설정 방법: docs/supabase-find-id-email.md)
 *
 * 가입 여부가 드러나지 않도록, 가입되지 않은 이메일이어도 같은 안내 문구를 보여준다.
 */
export const authFindIdService = {
  async requestLoginIdByEmail(email: string): Promise<FindIdRequestResult> {
    const em = email.trim().toLowerCase();

    if (!em) {
      return { ok: false, message: '이메일을 입력해 주세요.' };
    }
    if (!isValidEmail(em)) {
      return { ok: false, message: '이메일 형식을 확인해 주세요.' };
    }

    const { error } = await supabase.auth.signInWithOtp({
      email: em,
      options: { shouldCreateUser: false },
    });

    const sentMessage =
      '가입된 이메일이라면 아이디를 메일로 보내드렸어요. 메일함(스팸함 포함)을 확인해 주세요.';

    if (!error) {
      return { ok: true, message: sentMessage };
    }

    const lower = (error.message ?? '').toLowerCase();
    const code = (error.code ?? '').toLowerCase();

    // 가입되지 않은 이메일 — 가입 여부를 노출하지 않음
    if (
      code === 'otp_disabled' ||
      code === 'user_not_found' ||
      lower.includes('signups not allowed') ||
      lower.includes('user not found')
    ) {
      return { ok: true, message: sentMessage };
    }

    if (
      code === 'over_email_send_rate_limit' ||
      lower.includes('rate limit') ||
      lower.includes('security purposes')
    ) {
      return {
        ok: false,
        message: '요청이 너무 잦아요. 잠시 후 다시 시도해 주세요.',
      };
    }

    console.warn('[authFindIdService.requestLoginIdByEmail]', error.message);
    return {
      ok: false,
      message: __DEV__
        ? `메일 발송에 실패했어요.\n\n(개발) ${error.message}`
        : '메일 발송에 실패했어요. 잠시 후 다시 시도해 주세요.',
    };
  },
};
