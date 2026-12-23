import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from '@/services/supabase';

import {
  ACTIVE_VERIFICATION_PROVIDER,
  DEFAULT_IDENTITY_VERIFICATION,
} from '../constants/sellerOnboarding.constants';
import {
  IdentityVerificationResult,
  getIdentityVerificationProvider,
} from './identityVerificationProvider';
import {
  BuyerProfileSnapshot,
  SellerApplication,
  SellerApplicationStatus,
  SellerBasicInfo,
  SellerBasicInfoDraft,
  SellerIdentityVerification,
} from '../types/sellerOnboarding.types';

/**
 * 판매자 신청 (SELL-001~004)
 *
 * - 신청 제출·상태 조회: Supabase RPC (docs/supabase-seller-application.sql)
 *   submit_seller_application / get_my_seller_application
 * - 본인·성인 인증: 실제 업체 연동 전 임시 — 가입 정보(닉네임·생년월일)로 대체.
 *   서버도 제출 시 users.birth_date로 만 19세 이상을 다시 검증한다.
 * - 프로필 입력값(지역·소개·SNS): 제출 전까지는 기기에 임시 저장(사용자별)
 */

const ADULT_MIN_AGE = 19;
const VERIFICATION_KEY_PREFIX = '@my-date-app/seller-onboarding/verification/';
const DRAFT_KEY_PREFIX = '@my-date-app/seller-onboarding/basic-info/';

type CurrentUser = {
  userId: string;
  nickname: string;
  birthDate: string | null;
};

type MyApplicationRpc = {
  application: {
    application_id: string;
    status: string;
    rejection_reason: string | null;
    applied_at: string | null;
    reviewed_at: string | null;
  } | null;
  profile: {
    region: string | null;
    introduction: string | null;
    sns_links: SellerBasicInfoDraft['snsLinks'] | null;
    approval_status: string | null;
  } | null;
} | null;

const KNOWN_STATUSES: SellerApplicationStatus[] = [
  'PENDING',
  'NEED_MORE_INFO',
  'APPROVED',
  'REJECTED',
];

const SUBMIT_ERROR_MESSAGES: Record<string, string> = {
  NOT_AUTHENTICATED: '로그인이 필요해요. 다시 로그인해 주세요.',
  PROFILE_NOT_FOUND: '회원 정보를 찾을 수 없어요. 고객센터로 문의해 주세요.',
  ACCOUNT_NOT_ACTIVE: '이용이 제한된 계정은 판매자 신청을 할 수 없어요.',
  ALREADY_SELLER: '이미 판매자로 활동 중인 계정이에요.',
  NOT_ADULT: '만 19세 이상만 판매자로 신청할 수 있어요.',
  REGION_REQUIRED: '활동 지역을 선택해 주세요.',
  INTRODUCTION_LENGTH: '자기소개는 10자 이상 500자 이내로 입력해 주세요.',
  ALREADY_APPLIED: '이미 심사 중이거나 승인된 신청이 있어요.',
  SELLER_SUSPENDED: '활동이 정지된 판매자 계정이에요. 고객센터로 문의해 주세요.',
};

let currentUserCache: CurrentUser | null = null;

async function getCurrentUser(): Promise<CurrentUser | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    currentUserCache = null;
    return null;
  }
  if (currentUserCache?.userId === user.id) {
    return currentUserCache;
  }

  const { data } = await supabase
    .from('users')
    .select('nickname, birth_date')
    .eq('user_id', user.id)
    .maybeSingle();

  currentUserCache = {
    userId: user.id,
    nickname: String(data?.nickname ?? '').trim(),
    birthDate: data?.birth_date ? String(data.birth_date) : null,
  };
  return currentUserCache;
}

/** 만 나이 (생년월일 YYYY-MM-DD 기준) */
function ageFromBirthDate(birthDate: string, now = new Date()): number {
  const [y, m, d] = birthDate.split('-').map(Number);
  let age = now.getFullYear() - y;
  const beforeBirthday =
    now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d);
  if (beforeBirthday) {
    age -= 1;
  }
  return age;
}

function birthYearOf(birthDate: string | null): number | undefined {
  if (!birthDate) {
    return undefined;
  }
  const year = Number(birthDate.slice(0, 4));
  return Number.isFinite(year) ? year : undefined;
}

async function readJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

async function writeJson(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 임시 저장 실패는 무시 (제출 시 서버에 저장됨)
  }
}

async function fetchMyApplication(): Promise<MyApplicationRpc> {
  const { data, error } = await supabase.rpc('get_my_seller_application');
  if (error) {
    console.warn('[sellerOnboardingService.getApplication]', error.message);
    return null;
  }
  return (data ?? null) as MyApplicationRpc;
}

function mapApplication(
  userId: string,
  rpc: MyApplicationRpc
): SellerApplication {
  const app = rpc?.application;
  // 신청 없음 / 취소(CANCELED)한 신청 → 새로 신청 가능
  if (!app || app.status === 'CANCELED') {
    return { userId, status: 'NOT_APPLIED' };
  }
  const status = KNOWN_STATUSES.includes(app.status as SellerApplicationStatus)
    ? (app.status as SellerApplicationStatus)
    : 'PENDING';
  return {
    userId,
    status,
    applicationId: app.application_id,
    appliedAt: app.applied_at ?? undefined,
    reviewedAt: app.reviewed_at ?? undefined,
    rejectionReason: app.rejection_reason ?? undefined,
  };
}

function cleanSnsLinks(
  links: SellerBasicInfoDraft['snsLinks']
): SellerBasicInfoDraft['snsLinks'] {
  const out: SellerBasicInfoDraft['snsLinks'] = {};
  (['instagram', 'youtube', 'other'] as const).forEach((key) => {
    const value = links[key]?.trim();
    if (value) {
      out[key] = value;
    }
  });
  return out;
}

export const sellerOnboardingService = {
  async getCurrentBuyer(): Promise<BuyerProfileSnapshot> {
    const user = await getCurrentUser();
    if (!user) {
      return { userId: '', nickname: '' };
    }
    return {
      userId: user.userId,
      nickname: user.nickname,
      age: user.birthDate ? ageFromBirthDate(user.birthDate) : undefined,
    };
  },

  async getApplication(): Promise<SellerApplication> {
    const user = await getCurrentUser();
    if (!user) {
      return { userId: '', status: 'NOT_APPLIED' };
    }
    return mapApplication(user.userId, await fetchMyApplication());
  },

  async getVerification(): Promise<SellerIdentityVerification> {
    const user = await getCurrentUser();
    if (!user) {
      return { ...DEFAULT_IDENTITY_VERIFICATION, userId: '' };
    }
    const saved = await readJson<SellerIdentityVerification>(
      VERIFICATION_KEY_PREFIX + user.userId
    );
    return saved ?? { ...DEFAULT_IDENTITY_VERIFICATION, userId: user.userId };
  },

  async saveVerification(
    verification: SellerIdentityVerification
  ): Promise<void> {
    if (!verification.userId) {
      return;
    }
    await writeJson(VERIFICATION_KEY_PREFIX + verification.userId, verification);
  },

  /**
   * 임시 본인·성인 인증: 인증 버튼 흐름은 유지하고 결과는 가입 정보로 채운다.
   * 만 19세 미만이면 실패 처리.
   */
  async startIdentityVerification(): Promise<IdentityVerificationResult> {
    const user = await getCurrentUser();
    if (!user) {
      return {
        success: false,
        isAdult: false,
        provider: ACTIVE_VERIFICATION_PROVIDER,
        failureReason: '로그인이 필요해요.',
      };
    }

    await this.saveVerification({
      userId: user.userId,
      status: 'IN_PROGRESS',
      provider: ACTIVE_VERIFICATION_PROVIDER,
    });

    const provider = getIdentityVerificationProvider(
      ACTIVE_VERIFICATION_PROVIDER
    );
    const result = await provider.startVerification();

    const age = user.birthDate ? ageFromBirthDate(user.birthDate) : 0;
    const isAdult = age >= ADULT_MIN_AGE;

    if (result.success && isAdult) {
      await this.saveVerification({
        userId: user.userId,
        status: 'VERIFIED',
        verifiedAt: new Date().toISOString(),
        provider: result.provider,
        isAdult: true,
        verifiedName: user.nickname,
        birthYear: birthYearOf(user.birthDate),
      });
      return { ...result, isAdult: true };
    }

    await this.saveVerification({
      userId: user.userId,
      status: 'FAILED',
      provider: result.provider,
    });
    return {
      ...result,
      success: false,
      isAdult,
      failureReason:
        result.failureReason ??
        (isAdult ? undefined : '만 19세 이상만 판매자로 신청할 수 있어요.'),
    };
  },

  async getVerifiedIdentitySnapshot(): Promise<{
    verifiedName: string;
    age: number;
    identityVerified: boolean;
    adultVerified: boolean;
  } | null> {
    const user = await getCurrentUser();
    if (!user) {
      return null;
    }
    const verification = await this.getVerification();
    if (verification.status !== 'VERIFIED' || !user.birthDate) {
      return null;
    }

    const age = ageFromBirthDate(user.birthDate);
    return {
      verifiedName: user.nickname,
      age,
      identityVerified: true,
      adultVerified: age >= ADULT_MIN_AGE,
    };
  },

  /** 제출 전 임시 저장값 → 없으면 서버의 신청 프로필(재신청 시) */
  async getBasicInfoDraft(): Promise<SellerBasicInfoDraft> {
    const user = await getCurrentUser();
    if (user) {
      const saved = await readJson<SellerBasicInfoDraft>(
        DRAFT_KEY_PREFIX + user.userId
      );
      if (saved) {
        return {
          region: saved.region ?? '',
          introduction: saved.introduction ?? '',
          snsLinks: { ...saved.snsLinks },
        };
      }

      const profile = (await fetchMyApplication())?.profile;
      if (profile) {
        return {
          region: profile.region ?? '',
          introduction: profile.introduction ?? '',
          snsLinks: { ...(profile.sns_links ?? {}) },
        };
      }
    }

    return { region: '', introduction: '', snsLinks: {} };
  },

  async saveBasicInfoDraft(
    draft: SellerBasicInfoDraft
  ): Promise<SellerBasicInfo> {
    const user = await getCurrentUser();
    const identity = await this.getVerifiedIdentitySnapshot();
    if (!user || !identity?.identityVerified || !identity.adultVerified) {
      throw new Error('본인·성인 인증이 완료되지 않았어요.');
    }

    const cleaned: SellerBasicInfoDraft = {
      region: draft.region.trim(),
      introduction: draft.introduction.trim(),
      snsLinks: cleanSnsLinks(draft.snsLinks),
    };
    await writeJson(DRAFT_KEY_PREFIX + user.userId, cleaned);

    return {
      userId: user.userId,
      ...identity,
      ...cleaned,
    };
  },

  /** 서버에 신청 제출. 실패 시 사용자에게 보여줄 문구로 Error를 던진다. */
  async submitSellerApplication(): Promise<SellerApplication> {
    const user = await getCurrentUser();
    if (!user) {
      throw new Error(SUBMIT_ERROR_MESSAGES.NOT_AUTHENTICATED);
    }

    const draft = await readJson<SellerBasicInfoDraft>(
      DRAFT_KEY_PREFIX + user.userId
    );
    if (!draft) {
      throw new Error('프로필 정보를 먼저 입력해 주세요.');
    }

    const { data, error } = await supabase.rpc('submit_seller_application', {
      p_region: draft.region,
      p_introduction: draft.introduction,
      p_sns_links: cleanSnsLinks(draft.snsLinks),
    });

    if (error) {
      console.warn('[sellerOnboardingService.submit]', error.code, error.message);
      const known = SUBMIT_ERROR_MESSAGES[error.message?.trim() ?? ''];
      if (known) {
        throw new Error(known);
      }
      if (error.code === 'PGRST202') {
        throw new Error(
          '판매자 신청 기능이 서버에 아직 설정되지 않았어요. (docs/supabase-seller-application.sql 실행 필요)'
        );
      }
      throw new Error(
        __DEV__
          ? `신청 제출에 실패했어요.\n\n(개발) ${error.code ?? ''} ${error.message}`
          : '신청 제출에 실패했어요. 잠시 후 다시 시도해 주세요.'
      );
    }

    // 제출 완료 → 임시 저장값 정리 (이후엔 서버 값 사용)
    try {
      await AsyncStorage.removeItem(DRAFT_KEY_PREFIX + user.userId);
    } catch {
      // ignore
    }

    return mapApplication(user.userId, data as MyApplicationRpc);
  },

  /** 신청 화면·완료 화면용: 서버 신청 프로필 → 없으면 임시 저장값 */
  async getBasicInfo(): Promise<SellerBasicInfo | null> {
    const user = await getCurrentUser();
    const identity = await this.getVerifiedIdentitySnapshot();
    if (!user || !identity) {
      return null;
    }

    const draft = await this.getBasicInfoDraft();
    if (!draft.region && !draft.introduction) {
      return null;
    }

    return {
      userId: user.userId,
      ...identity,
      region: draft.region,
      introduction: draft.introduction,
      snsLinks: { ...draft.snsLinks },
    };
  },

  /** 개발용: 이 기기에 저장된 인증·임시 입력값 초기화 (서버 신청은 그대로) */
  async resetLocalProgress(): Promise<void> {
    const user = await getCurrentUser();
    if (!user) {
      return;
    }
    try {
      await AsyncStorage.multiRemove([
        VERIFICATION_KEY_PREFIX + user.userId,
        DRAFT_KEY_PREFIX + user.userId,
      ]);
    } catch {
      // ignore
    }
  },
};
