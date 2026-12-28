import { supabase } from '@/services/supabase';

import { LoginFailure, LoginResult } from '../types/login.types';

import {
  BLOCKED_ACCOUNT_MESSAGES,
  ensurePublicUserProfileFromAuthUser,
  fetchProfileByAuthId,
} from './authUserProfileService';

const MAX_CONSECUTIVE_FAILURES = 5;
let consecutiveFailures = 0;

function failure(
  code: LoginFailure['code'],
  message: string
): LoginFailure {
  return { ok: false, code, message };
}

function mapAuthErrorMessage(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return '아이디 또는 비밀번호가 일치하지 않아요.';
  }
  if (lower.includes('email not confirmed')) {
    return '이메일 인증을 완료한 뒤 다시 로그인해 주세요.';
  }
  return '로그인에 실패했어요. 잠시 후 다시 시도해 주세요.';
}

export const authLoginService = {
  resetFailureCount(): void {
    consecutiveFailures = 0;
  },

  async signIn(loginId: string, password: string): Promise<LoginResult> {
    const id = loginId.trim();
    const pw = password;

    if (!id) {
      return failure('EMPTY_USER_ID', '아이디를 입력해 주세요.');
    }
    if (!pw) {
      return failure('EMPTY_PASSWORD', '비밀번호를 입력해 주세요.');
    }

    if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
      return failure(
        'RATE_LIMITED',
        '로그인 시도가 여러 번 실패했어요. 잠시 후 다시 시도해 주세요.'
      );
    }

    const { data: email, error: rpcError } = await supabase.rpc(
      'get_email_by_login_id',
      { p_login_id: id }
    );

    if (rpcError) {
      return failure(
        'NETWORK_ERROR',
        '서버에 연결하지 못했어요. 네트워크를 확인해 주세요.'
      );
    }

    if (!email || typeof email !== 'string') {
      consecutiveFailures += 1;
      return failure(
        'INVALID_CREDENTIALS',
        '아이디 또는 비밀번호가 일치하지 않아요.'
      );
    }

    const { data: authData, error: signInError } =
      await supabase.auth.signInWithPassword({
        email,
        password: pw,
      });

    if (signInError || !authData.session) {
      consecutiveFailures += 1;
      return failure(
        'INVALID_CREDENTIALS',
        mapAuthErrorMessage(signInError?.message ?? '')
      );
    }

    let profile = await fetchProfileByAuthId(authData.user.id);

    if (!profile) {
      // 가입 중 public.users 저장만 실패한 계정 — 가입 시 metadata로 프로필 복구
      const repaired = await ensurePublicUserProfileFromAuthUser(authData.user);
      if (repaired.ok) {
        profile = await fetchProfileByAuthId(authData.user.id);
      }
    }

    if (!profile) {
      await supabase.auth.signOut();
      consecutiveFailures += 1;
      return failure(
        'INVALID_CREDENTIALS',
        '회원 정보를 찾을 수 없어요. 고객센터로 문의해 주세요.'
      );
    }

    if (profile.account_status === 'WITHDRAWN') {
      await supabase.auth.signOut();
      consecutiveFailures += 1;
      return failure('WITHDRAWN', BLOCKED_ACCOUNT_MESSAGES.WITHDRAWN);
    }

    if (profile.account_status === 'SUSPENDED') {
      await supabase.auth.signOut();
      consecutiveFailures += 1;
      return failure('SUSPENDED', BLOCKED_ACCOUNT_MESSAGES.SUSPENDED);
    }

    consecutiveFailures = 0;
    const expiresAt = new Date(authData.session.expires_at! * 1000);

    return {
      ok: true,
      userId: profile.login_id,
      accessToken: authData.session.access_token,
      expiresAt: expiresAt.toISOString(),
    };
  },
};