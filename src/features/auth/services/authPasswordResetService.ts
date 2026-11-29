import * as Linking from 'expo-linking';

import { supabase } from '@/services/supabase';

import { establishSessionFromAuthUrl } from './authLinkService';

import {
  isValidEmail,
  isValidPassword,
  passwordPolicyMessage,
} from '../utils/signupValidation';

export type PasswordResetRequestResult =
  | { ok: true; message: string }
  | { ok: false; message: string };

export type PasswordUpdateResult =
  | { ok: true }
  | { ok: false; message: string };

function passwordResetRedirectUrl(): string {
  return Linking.createURL('auth/reset-password');
}

export const authPasswordResetService = {
  async requestResetByLoginIdAndEmail(
    loginId: string,
    email: string
  ): Promise<PasswordResetRequestResult> {
    const id = loginId.trim();
    const em = email.trim().toLowerCase();

    if (!id) {
      return { ok: false, message: '아이디를 입력해 주세요.' };
    }
    if (id.length < 4) {
      return { ok: false, message: '아이디는 4자 이상 입력해 주세요.' };
    }
    if (!em) {
      return { ok: false, message: '이메일을 입력해 주세요.' };
    }
    if (!isValidEmail(em)) {
      return { ok: false, message: '이메일 형식을 확인해 주세요.' };
    }

    const { data: resolvedEmail, error: rpcError } = await supabase.rpc(
      'get_email_by_login_id',
      { p_login_id: id }
    );

    if (rpcError) {
      return {
        ok: false,
        message: '서버에 연결하지 못했어요. 네트워크를 확인해 주세요.',
      };
    }

    if (!resolvedEmail || typeof resolvedEmail !== 'string') {
      return {
        ok: false,
        message: '아이디 또는 이메일이 일치하지 않아요.',
      };
    }

    if (resolvedEmail.trim().toLowerCase() !== em) {
      return {
        ok: false,
        message: '아이디 또는 이메일이 일치하지 않아요.',
      };
    }

    const redirectTo = passwordResetRedirectUrl();
    const { error } = await supabase.auth.resetPasswordForEmail(resolvedEmail, {
      redirectTo,
    });

    if (error) {
      console.warn('[authPasswordResetService.requestReset]', error.message);
      if (__DEV__) {
        return {
          ok: false,
          message: `재설정 메일 발송에 실패했어요.\n\n(개발) ${error.message}`,
        };
      }
      return {
        ok: false,
        message: '재설정 메일 발송에 실패했어요. 잠시 후 다시 시도해 주세요.',
      };
    }

    return {
      ok: true,
      message:
        '비밀번호 재설정 링크를 이메일로 보냈어요. 메일함(스팸함 포함)을 확인해 주세요.',
    };
  },

  async establishSessionFromRecoveryUrl(url: string): Promise<boolean> {
    return establishSessionFromAuthUrl(url);
  },

  async updatePasswordAfterRecovery(
    password: string,
    passwordConfirm: string
  ): Promise<PasswordUpdateResult> {
    if (!isValidPassword(password)) {
      return { ok: false, message: passwordPolicyMessage() };
    }
    if (password !== passwordConfirm) {
      return { ok: false, message: '비밀번호가 일치하지 않아요.' };
    }

    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      return {
        ok: false,
        message:
          '재설정 링크가 만료되었거나 유효하지 않아요. 비밀번호 찾기를 다시 진행해 주세요.',
      };
    }

    const { error } = await supabase.auth.updateUser({ password });

    if (error) {
      console.warn('[authPasswordResetService.updatePassword]', error.message);
      return {
        ok: false,
        message: '비밀번호 변경에 실패했어요. 잠시 후 다시 시도해 주세요.',
      };
    }

    await supabase.auth.signOut();
    return { ok: true };
  },
};