import { supabase } from '@/services/supabase';
import { sellerOnboardingService } from '@/features/seller-onboarding/services/sellerOnboardingService';
import { SellerApplicationStatus } from '@/features/seller-onboarding/types/sellerOnboarding.types';

/**
 * 마이페이지 상단 정보 + 판매자 전환 상태
 *
 * - 판매자 여부는 seller_profiles.approval_status로 판단한다.
 *   신청만 한 상태에서도 프로필 행이 INACTIVE로 만들어지므로 행 존재만으로는 판매자가 아니다.
 * - ACTIVE가 아니면 판매자 신청 상태(get_my_seller_application)로 안내를 고른다.
 */
export type MySellerState =
  | { kind: 'SELLER' }
  | { kind: 'SUSPENDED' }
  | { kind: 'APPLICATION'; status: SellerApplicationStatus };

export type MyPageSummary = {
  nickname: string;
  seller: MySellerState;
};

export async function getMyPageSummary(): Promise<MyPageSummary | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return null;
  }

  const [{ data: userRow }, { data: sellerRow }] = await Promise.all([
    supabase
      .from('users')
      .select('nickname')
      .eq('user_id', user.id)
      .maybeSingle(),
    supabase
      .from('seller_profiles')
      .select('approval_status')
      .eq('user_id', user.id)
      .maybeSingle(),
  ]);

  const nickname = String(userRow?.nickname ?? '').trim();
  const approval = sellerRow?.approval_status as string | undefined;

  if (approval === 'ACTIVE') {
    return { nickname, seller: { kind: 'SELLER' } };
  }
  if (approval === 'SUSPENDED') {
    return { nickname, seller: { kind: 'SUSPENDED' } };
  }

  const application = await sellerOnboardingService.getApplication();
  return {
    nickname,
    seller: { kind: 'APPLICATION', status: application.status },
  };
}
