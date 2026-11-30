import { Stack } from 'expo-router';

import BuyerAuthGate from '@/features/auth/components/BuyerAuthGate';

/** 판매자 신청 — 로그인한 회원만 (신청은 계정 기준으로 서버에 저장) */
export default function SellerOnboardingLayout() {
  return (
    <BuyerAuthGate>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="profile" />
        <Stack.Screen name="verification" />
        <Stack.Screen name="application" />
        <Stack.Screen name="additional-verification" />
        <Stack.Screen name="status" />
        <Stack.Screen name="complete" />
      </Stack>
    </BuyerAuthGate>
  );
}
