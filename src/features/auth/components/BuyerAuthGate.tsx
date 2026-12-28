import { useRouter, type Href } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, View } from 'react-native';

import { COLORS } from '@/constants/colors';
import { appAlert } from '@/utils/appAlert';

import { authSessionService } from '../services/authSessionService';

type Props = {
  children: React.ReactNode;
};

/**
 * 구매자 영역 — 로그인 세션 없으면 COM-002로 이동.
 * 진입 시·앱 복귀(foreground) 시 계정 상태를 재확인해 정지·탈퇴가 확인되면 로그아웃 후 안내.
 * 조회 실패는 로그아웃 사유가 아니다 (enforceAccountStatus가 null 반환).
 */
export default function BuyerAuthGate({ children }: Props) {
  const router = useRouter();
  const [allowed, setAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    let mounted = true;

    const kickToLogin = (blockedMessage: string) => {
      router.replace('/login' as Href);
      appAlert('로그인 실패', blockedMessage);
    };

    (async () => {
      await authSessionService.clearInvalidSessions();
      const loggedIn = await authSessionService.isLoggedIn();
      if (!mounted) {
        return;
      }
      if (!loggedIn) {
        router.replace('/login' as Href);
        return;
      }
      const blocked = await authSessionService.enforceAccountStatus();
      if (!mounted) {
        return;
      }
      if (blocked) {
        kickToLogin(blocked.blockedMessage);
        return;
      }
      setAllowed(true);
    })();

    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        return;
      }
      void (async () => {
        const blocked = await authSessionService.enforceAccountStatus();
        if (mounted && blocked) {
          kickToLogin(blocked.blockedMessage);
        }
      })();
    });

    return () => {
      mounted = false;
      sub.remove();
    };
  }, [router]);

  if (allowed !== true) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator color={COLORS.primary} />
      </View>
    );
  }

  return <>{children}</>;
}

const styles = StyleSheet.create({
  loader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.background,
  },
});
