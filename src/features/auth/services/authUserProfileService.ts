import type { User } from '@supabase/supabase-js';

import { supabase } from '@/services/supabase';

import { PublicUserProfileUpsert } from '../types/publicUserRow.types';

export type UserAccountStatus = 'ACTIVE' | 'SUSPENDED' | 'WITHDRAWN';

/** 로그인·세션 복원 공통 — 이용 불가 계정 안내 문구 */
export const BLOCKED_ACCOUNT_MESSAGES = {
  WITHDRAWN: '탈퇴한 회원은 로그인할 수 없어요.',
  SUSPENDED: '이용이 정지된 계정이에요. 고객센터로 문의해 주세요.',
} as const;

export type BlockedAccountStatus = keyof typeof BLOCKED_ACCOUNT_MESSAGES;

/**
 * 세션 복원용 계정 상태 조회.
 * 조회 실패(네트워크 등)·행 없음은 null — 호출부는 null이면 "확인 못 함"으로 취급해야 한다.
 */
export async function fetchAccountStatusByAuthId(
  authUserId: string
): Promise<UserAccountStatus | null> {
  const { data, error } = await supabase
    .from('users')
    .select('account_status')
    .eq('user_id', authUserId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }
  return (data.account_status as UserAccountStatus | null) ?? null;
}

export type UserProfileRow = {
  login_id: string;
  nickname: string;
  account_status: UserAccountStatus;
};

export type ProfileWriteResult =
  | { ok: true }
  | { ok: false; code?: string; message: string };

export async function fetchProfileByAuthId(
  authUserId: string
): Promise<UserProfileRow | null> {
  const { data, error } = await supabase
    .from('users')
    .select('login_id, nickname, account_status')
    .eq('user_id', authUserId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  const loginId = String(data.login_id ?? '').trim();
  if (!loginId) {
    return null;
  }

  return data as UserProfileRow;
}

export async function upsertPublicUserProfile(
  row: PublicUserProfileUpsert
): Promise<ProfileWriteResult> {
  const { error: profileError } = await supabase.from('users').upsert(row, {
    onConflict: 'user_id',
  });

  if (!profileError) {
    return { ok: true };
  }

  console.warn('[upsertPublicUserProfile]', profileError.message, profileError);

  if (profileError.code === '42501') {
    return {
      ok: false,
      code: profileError.code,
      message:
        '프로필 저장 권한이 없어요. 이미 가입된 정보와 다르면 고객센터로 문의해 주세요.',
    };
  }
  if (profileError.code === '23505') {
    return {
      ok: false,
      code: profileError.code,
      message: '이미 사용 중인 아이디·닉네임·이메일·휴대폰 번호예요.',
    };
  }

  const detail =
    __DEV__ && profileError.message ? ` (개발) ${profileError.message}` : '';
  return {
    ok: false,
    code: profileError.code,
    message: `프로필 저장에 실패했어요.${detail}`,
  };
}

export type EnsureProfileResult =
  | { ok: true; created: boolean }
  | { ok: false; message: string };

/** 이메일 인증 직후 등 — metadata 기준으로 public.users 행 생성·보정 */
export async function ensurePublicUserProfileFromAuthUser(
  user: User
): Promise<EnsureProfileResult> {
  const complete = await fetchProfileByAuthId(user.id);
  if (complete) {
    return { ok: true, created: false };
  }

  const meta = user.user_metadata ?? {};
  const loginId = String(meta.login_id ?? '').trim();
  const nickname = String(meta.nickname ?? '').trim();
  const phone = String(meta.phone_number ?? '').replace(/\D/g, '');
  const birthDate = String(meta.birth_date ?? '').trim();
  const marketing = Boolean(meta.marketing_opt_in);
  const email = (user.email ?? '').trim().toLowerCase();

  if (!loginId || !nickname || !birthDate || !email) {
    return {
      ok: false,
      message:
        '가입 프로필 정보가 없어요. 회원가입을 다시 진행하거나 고객센터로 문의해 주세요.',
    };
  }

  const wrote = await upsertPublicUserProfile({
    user_id: user.id,
    login_id: loginId,
    nickname,
    email,
    phone_number: phone || null,
    birth_date: birthDate,
    marketing_opt_in: marketing,
  });

  if (!wrote.ok) {
    return { ok: false, message: wrote.message };
  }

  return { ok: true, created: true };
}