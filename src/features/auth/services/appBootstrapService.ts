import type { Href } from 'expo-router';

import { authSessionService } from './authSessionService';

export type BootstrapSuccess = {
  kind: 'success';
  nextHref: Href;
  /** 정지·탈퇴 계정 세션을 정리한 경우 이동 후 보여줄 안내 */
  blockedMessage?: string;
};

export type BootstrapForceUpdate = {
  kind: 'force_update';
};

export type BootstrapError = {
  kind: 'error';
  code: 'INIT_FAILED' | 'NETWORK_REQUIRED';
  message: string;
};

export type BootstrapResult =
  | BootstrapSuccess
  | BootstrapForceUpdate
  | BootstrapError;

const FORCE_UPDATE_REQUIRED = false;

const MIN_SPLASH_DISPLAY_MS = 1400;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * 앱 초기 구동: 스토리지 워밍업, 세션 정리, 이동 경로 결정
 */
export async function runAppBootstrap(): Promise<BootstrapResult> {
  const startedAt = Date.now();

  try {
    await authSessionService.warmUp();
    await authSessionService.clearInvalidSessions();
    /** 복원된 세션의 계정이 정지·탈퇴로 확인되면 로그아웃 (조회 실패 시엔 유지) */
    const blocked = await authSessionService.enforceAccountStatus();

    if (FORCE_UPDATE_REQUIRED) {
      await delayRemainingSplash(startedAt);
      return { kind: 'force_update' };
    }

    await delayRemainingSplash(startedAt);

    /** 스플래시 직후 로그인 화면으로 이동 */
    return {
      kind: 'success',
      nextHref: '/login',
      ...(blocked ? { blockedMessage: blocked.blockedMessage } : {}),
    };
  } catch {
    await delayRemainingSplash(startedAt);
    return {
      kind: 'error',
      code: 'INIT_FAILED',
      message: '앱을 시작하지 못했어요. 다시 시도해 주세요.',
    };
  }
}

async function delayRemainingSplash(startedAt: number): Promise<void> {
  const elapsed = Date.now() - startedAt;
  const remaining = MIN_SPLASH_DISPLAY_MS - elapsed;
  if (remaining > 0) {
    await delay(remaining);
  }
}
