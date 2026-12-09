import type { AuthError } from '@supabase/supabase-js';

import { AUTH_EMAIL_CONFIRMATION_ENABLED } from '@/constants/authConfig';
import { supabase } from '@/services/supabase';

import {
  fetchProfileByAuthId,
  upsertPublicUserProfile,
} from './authUserProfileService';

import {
  SignUpErrorCode,
  SignUpPayload,
  SignUpResult,
} from '../types/signup.types';
import {
  isOldEnoughToSignUp,
  isValidBirthDate,
  isValidEmail,
  isValidNickname,
  isValidPassword,
  isValidPhoneDigits,
  normalizePhone,
  passwordPolicyMessage,
  UNDER_AGE_MESSAGE,
} from '../utils/signupValidation';

function fail(code: SignUpErrorCode, message: string): SignUpResult {
  return { ok: false, code, message };
}

function mapSignUpAuthError(error: AuthError): string {
  const message = error.message ?? '';
  const lower = message.toLowerCase();
  const code = (error.code ?? '').toLowerCase();

  if (
    lower.includes('already registered') ||
    lower.includes('already exists') ||
    lower.includes('already been registered') ||
    code === 'user_already_exists'
  ) {
    return '이미 가입된 이메일이에요.';
  }
  if (lower.includes('password') || code === 'weak_password') {
    return passwordPolicyMessage();
  }
  if (
    lower.includes('signup') &&
    (lower.includes('disabled') || lower.includes('not allowed'))
  ) {
    return 'Supabase에서 이메일 회원가입이 꺼져 있어요. Authentication → Providers → Email에서 Enable sign ups를 켜 주세요.';
  }
  if (lower.includes('rate limit') || lower.includes('too many')) {
    return '요청이 너무 많아요. 잠시 후 다시 시도해 주세요.';
  }
  if (
    lower.includes('invalid api key') ||
    lower.includes('jwt') ||
    lower.includes('apikey')
  ) {
    return '앱과 Supabase 연결 키가 맞지 않아요. `src/services/supabase.ts`의 anon(또는 publishable) 키를 확인해 주세요.';
  }
  // 가입 트리거의 나이 검사 (앱 검사를 우회한 경우)
  if (lower.includes('under_age')) {
    return UNDER_AGE_MESSAGE;
  }
  // 가입 트리거의 unique 위반 (중복확인 이후 다른 사람이 먼저 가입) — 가입 전체 롤백됨
  if (code === '23505' || lower.includes('duplicate key')) {
    if (lower.includes('login_id')) {
      return '이미 사용 중인 아이디예요. 아이디 중복 확인을 다시 해 주세요.';
    }
    if (lower.includes('nickname')) {
      return '이미 사용 중인 닉네임이에요. 닉네임 중복 확인을 다시 해 주세요.';
    }
    if (lower.includes('phone')) {
      return '이미 가입된 휴대폰 번호예요.';
    }
    return '이미 사용 중인 정보가 있어요. 중복 확인을 다시 해 주세요.';
  }
  if (
    lower.includes('database error') ||
    lower.includes('trigger') ||
    lower.includes('transaction is aborted')
  ) {
    // 가입 트리거의 users insert 실패 → 가입 전체가 롤백됨 (반쪽 계정 없음)
    // 중복확인 이후 다른 사람이 같은 아이디·닉네임·휴대폰으로 먼저 가입한 경우가 대부분
    const base =
      '가입 정보를 저장하지 못했어요. 아이디·닉네임·휴대폰 번호 중복 확인을 다시 해 주세요.';
    return __DEV__
      ? `${base}\n\n(개발) ${message}\nSupabase Logs → Postgres에서 가입 시각의 에러를 확인하세요.`
      : base;
  }

  if (__DEV__ && message) {
    return `회원가입에 실패했어요.\n\n(개발용 상세)\n${message}`;
  }

  return '회원가입에 실패했어요. 잠시 후 다시 시도해 주세요.';
}

export const authSignupService = {
  async checkLoginIdAvailability(
    loginId: string
  ): Promise<{ available: boolean; message: string }> {
    const id = loginId.trim();
    if (!id) {
      return { available: false, message: '아이디를 입력해 주세요.' };
    }
    if (id.length < 4) {
      return {
        available: false,
        message: '아이디는 4자 이상 입력해 주세요.',
      };
    }

    const { data, error } = await supabase.rpc('check_login_id_available', {
      p_login_id: id,
    });

    if (error) {
      return {
        available: false,
        message: '중복 확인에 실패했어요. 다시 시도해 주세요.',
      };
    }

    if (data !== true) {
      return {
        available: false,
        message: '이미 사용 중인 아이디예요.',
      };
    }

    return { available: true, message: '사용 가능한 아이디예요.' };
  },

  /** @deprecated checkLoginIdAvailability 사용 */
  async checkUserIdAvailability(
    userId: string
  ): Promise<{ available: boolean; message: string }> {
    return this.checkLoginIdAvailability(userId);
  },

  async checkNicknameAvailability(
    nickname: string
  ): Promise<{ available: boolean; message: string }> {
    const value = nickname.trim();
    if (!value) {
      return { available: false, message: '닉네임을 입력해 주세요.' };
    }
    if (!isValidNickname(value)) {
      return {
        available: false,
        message: '닉네임은 2~30자로 입력해 주세요.',
      };
    }

    const { data, error } = await supabase.rpc('check_nickname_available', {
      p_nickname: value,
    });

    if (error) {
      return {
        available: false,
        message: '중복 확인에 실패했어요. 다시 시도해 주세요.',
      };
    }

    if (data !== true) {
      return {
        available: false,
        message: '이미 사용 중인 닉네임이에요.',
      };
    }

    return { available: true, message: '사용 가능한 닉네임이에요.' };
  },

  async verifyPhone(phone: string): Promise<{ ok: boolean; message: string }> {
    const digits = normalizePhone(phone);
    if (!isValidPhoneDigits(digits)) {
      return {
        ok: false,
        message: '올바른 휴대폰 번호를 입력해 주세요.',
      };
    }

    const { data, error } = await supabase.rpc('check_phone_available', {
      p_phone: digits,
    });

    if (error) {
      return {
        ok: false,
        message: '휴대폰 확인에 실패했어요. 다시 시도해 주세요.',
      };
    }

    if (data !== true) {
      return {
        ok: false,
        message: '이미 가입된 휴대폰 번호예요.',
      };
    }

    return {
      ok: true,
      message: '휴대폰 번호를 확인했어요. (본인인증 연동 전 임시)',
    };
  },

  async signUp(payload: SignUpPayload): Promise<SignUpResult> {
    const loginId = payload.loginId.trim();
    const nickname = payload.nickname.trim();
    const email = payload.email.trim().toLowerCase();
    const phone = normalizePhone(payload.phone);
    const birthDate = payload.birthDate.trim();

    if (!loginId) {
      return fail('EMPTY_USER_ID', '아이디를 입력해 주세요.');
    }
    if (!payload.loginIdVerified) {
      return fail('USER_ID_NOT_CHECKED', '아이디 중복 확인을 해 주세요.');
    }
    if (!nickname) {
      return fail('NICKNAME_REQUIRED', '닉네임을 입력해 주세요.');
    }
    if (!payload.nicknameVerified) {
      return fail('NICKNAME_NOT_CHECKED', '닉네임 중복 확인을 해 주세요.');
    }
    if (!isValidPassword(payload.password)) {
      return fail('INVALID_PASSWORD', passwordPolicyMessage());
    }
    if (payload.password !== payload.passwordConfirm) {
      return fail('PASSWORD_MISMATCH', '비밀번호가 일치하지 않아요.');
    }
    if (!isValidEmail(email)) {
      return fail('INVALID_EMAIL', '이메일 형식을 확인해 주세요.');
    }
    if (!isValidPhoneDigits(phone)) {
      return fail('INVALID_PHONE', '올바른 휴대폰 번호를 입력해 주세요.');
    }
    if (!payload.phoneVerified) {
      return fail('PHONE_NOT_VERIFIED', '휴대폰 번호 확인을 완료해 주세요.');
    }
    if (!isValidBirthDate(birthDate)) {
      return fail('INVALID_BIRTH_DATE', '생년월일을 YYYY-MM-DD 형식으로 입력해 주세요.');
    }
    if (!isOldEnoughToSignUp(birthDate)) {
      return fail('UNDER_AGE', UNDER_AGE_MESSAGE);
    }
    if (!payload.agreements.serviceTerms || !payload.agreements.privacyPolicy) {
      return fail('TERMS_REQUIRED', '필수 약관에 동의해 주세요.');
    }

    const loginOk = await this.checkLoginIdAvailability(loginId);
    if (!loginOk.available) {
      return fail('USER_ID_TAKEN', loginOk.message);
    }

    const nickOk = await this.checkNicknameAvailability(nickname);
    if (!nickOk.available) {
      return fail('NICKNAME_TAKEN', nickOk.message);
    }

    const { data: authData, error: signUpError } = await supabase.auth.signUp({
      email,
      password: payload.password,
      options: {
        data: {
          login_id: loginId,
          nickname,
          birth_date: birthDate,
          phone_number: phone,
          marketing_opt_in: payload.agreements.marketing,
        },
      },
    });

    if (signUpError) {
      console.warn('[authSignupService.signUp] auth', signUpError.message, signUpError);
      return fail('SERVER_ERROR', mapSignUpAuthError(signUpError));
    }

    if (!authData.user) {
      return fail('SERVER_ERROR', '회원가입에 실패했어요.');
    }

    if (!authData.session) {
      if (!AUTH_EMAIL_CONFIRMATION_ENABLED) {
        return fail(
          'SERVER_ERROR',
          '가입 직후 로그인 세션이 없어요. Supabase에서 이메일 인증을 꺼 주세요.\n\n' +
            'Authentication → Providers → Email → Confirm email 을 비활성화한 뒤 다시 가입해 주세요.\n\n' +
            '(현재 앱은 이메일 인증을 사용하지 않습니다.)'
        );
      }
      return fail(
        'EMAIL_CONFIRMATION_REQUIRED',
        '이메일 인증이 필요해요. 메일의 링크로 인증을 완료해 주세요.'
      );
    }

    // 정상: DB 트리거(on_auth_user_created_profile)가 가입과 같은 트랜잭션에서 users 행 생성
    // 대비: 트리거 SQL(docs/supabase-auth-signup-trigger.sql) 실행 전이면 앱에서 직접 저장
    const createdByTrigger = await fetchProfileByAuthId(authData.user.id);

    if (!createdByTrigger) {
      const profileWrite = await upsertPublicUserProfile({
        user_id: authData.user.id,
        login_id: loginId,
        nickname,
        email,
        phone_number: phone,
        birth_date: birthDate,
        marketing_opt_in: payload.agreements.marketing,
        role: 'BUYER',
        account_status: 'ACTIVE',
      });

      if (!profileWrite.ok) {
        console.warn('[authSignupService.signUp] users.upsert', profileWrite.message);
        await supabase.auth.signOut();
        return fail('SERVER_ERROR', profileWrite.message);
      }
    }

    await supabase.auth.signOut();

    return {
      ok: true,
      userId: loginId,
      accessToken: '',
      expiresAt: new Date(0).toISOString(),
    };
  },
};