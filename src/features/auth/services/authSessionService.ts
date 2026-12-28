import { supabase } from '@/services/supabase';

import { AuthSessionStatus } from '../types/authSession.types';

import {
  BLOCKED_ACCOUNT_MESSAGES,
  fetchAccountStatusByAuthId,
} from './authUserProfileService';

function statusFromExpiresAt(expiresAt?: number | null): AuthSessionStatus {
  if (!expiresAt) {
    return 'none';
  }
  const expiresMs = expiresAt * 1000;
  if (Number.isNaN(expiresMs) || expiresMs <= Date.now()) {
    return 'expired';
  }
  return 'valid';
}

export const authSessionService = {
  async warmUp(): Promise<void> {
    await supabase.auth.getSession();
  },

  async getSessionStatus(): Promise<AuthSessionStatus> {
    const { data } = await supabase.auth.getSession();
    const session = data.session;
    if (!session?.access_token) {
      return 'none';
    }
    return statusFromExpiresAt(session.expires_at);
  },

  async isLoggedIn(): Promise<boolean> {
    return (await this.getSessionStatus()) === 'valid';
  },

  async clearInvalidSessions(): Promise<void> {
    const { data } = await supabase.auth.getSession();
    const session = data.session;
    if (!session) {
      return;
    }
    if (statusFromExpiresAt(session.expires_at) !== 'valid') {
      await supabase.auth.signOut();
    }
  },

  /**
   * 세션 복원 시 계정 상태 재확인.
   * SUSPENDED/WITHDRAWN이 "확인된" 경우에만 로그아웃하고 안내 문구를 돌려준다.
   * 세션 없음·조회 실패·행 없음은 일시 오류일 수 있으므로 null(그대로 둠).
   */
  async enforceAccountStatus(): Promise<{ blockedMessage: string } | null> {
    try {
      const { data } = await supabase.auth.getSession();
      const userId = data.session?.user?.id;
      if (!userId) {
        return null;
      }
      const status = await fetchAccountStatusByAuthId(userId);
      if (status !== 'SUSPENDED' && status !== 'WITHDRAWN') {
        return null;
      }
      await supabase.auth.signOut();
      return { blockedMessage: BLOCKED_ACCOUNT_MESSAGES[status] };
    } catch {
      return null;
    }
  },

  async clearExpiredSession(): Promise<void> {
    await this.clearInvalidSessions();
  },

  /** Supabase가 세션을 관리합니다. 호출은 no-op에 가깝습니다. */
  async saveSession(): Promise<void> {
    await supabase.auth.getSession();
  },

  async signOut(): Promise<void> {
    await supabase.auth.signOut();
  },
};