import { supabase } from '@/services/supabase';

import { AuthSessionStatus } from '../types/authSession.types';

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

  /** 개발·테스트: Mock 세션 없음 — 로그인 화면에서 실제 계정 사용 */
  async signInDemo(): Promise<void> {
    const { error } = await supabase.auth.signInWithPassword({
      email: 'demo@example.com',
      password: 'demo1234',
    });
    if (error) {
      throw error;
    }
  },
};