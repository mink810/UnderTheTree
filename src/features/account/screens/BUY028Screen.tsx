import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { type Href, useFocusEffect, useRouter } from 'expo-router';
import { COLORS } from '@/constants/colors';
import { authSessionService } from '@/features/auth/services/authSessionService';
import { appAlert } from '@/utils/appAlert';
import {
  getMyPageSummary,
  type MyPageSummary,
  type MySellerState,
} from '../services/myPageService';

type MenuItem = { label: string; route?: Href };

const MENU_ITEMS: MenuItem[] = [
  { label: '예약 내역', route: '/reservations' },
  { label: '내가 작성한 후기', route: '/reviews' },
  { label: '알림', route: '/notifications' },
  { label: '포인트' },
  { label: '내 프로필' },
  { label: '설정' },
];

type SellerCardCopy = {
  title: string;
  description: string;
  actionLabel?: string;
  route?: Href;
};

function getSellerCardCopy(seller: MySellerState): SellerCardCopy {
  if (seller.kind === 'SELLER') {
    return {
      title: '판매자 모드',
      description: '상품·일정·예약을 관리하고 구매자와 대화해요.',
      actionLabel: '판매자 모드로 전환',
      route: '/seller/my',
    };
  }
  if (seller.kind === 'SUSPENDED') {
    return {
      title: '판매자 활동이 정지됐어요',
      description: '자세한 내용은 고객센터로 문의해 주세요.',
    };
  }
  switch (seller.status) {
    case 'PENDING':
      return {
        title: '판매자 신청을 심사하고 있어요',
        description: '심사 결과는 알림으로 알려드릴게요.',
        actionLabel: '신청 상태 보기',
        route: '/seller-onboarding/status',
      };
    case 'NEED_MORE_INFO':
      return {
        title: '판매자 신청에 추가 정보가 필요해요',
        description: '요청 내용을 확인하고 보완해 주세요.',
        actionLabel: '신청 상태 보기',
        route: '/seller-onboarding/status',
      };
    case 'REJECTED':
      return {
        title: '판매자 신청이 반려됐어요',
        description: '반려 사유를 확인하고 다시 신청할 수 있어요.',
        actionLabel: '신청 상태 보기',
        route: '/seller-onboarding/status',
      };
    case 'APPROVED':
      return {
        title: '판매자 신청이 승인됐어요',
        description: '판매자 활동을 시작해 보세요.',
        actionLabel: '시작하기',
        route: '/seller-onboarding/complete',
      };
    case 'NOT_APPLIED':
    default:
      return {
        title: '판매자로 활동해 보세요',
        description: '신청 후 심사를 거쳐 판매자로 등록돼요.',
        actionLabel: '판매자 등록하기',
        route: '/seller-onboarding',
      };
  }
}

/** BUY-028 마이페이지 (구매자) */
export default function BUY028Screen() {
  const router = useRouter();
  const [summary, setSummary] = useState<MyPageSummary | null>(null);
  const [loading, setLoading] = useState(true);

  // 판매자 신청 후 돌아왔을 때도 상태가 바뀌어 있도록 화면에 들어올 때마다 다시 읽는다.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      void (async () => {
        try {
          const next = await getMyPageSummary();
          if (active) {
            setSummary(next);
          }
        } finally {
          if (active) {
            setLoading(false);
          }
        }
      })();
      return () => {
        active = false;
      };
    }, [])
  );

  const handleLogout = () => {
    appAlert('로그아웃', '로그아웃할까요?', [
      { text: '취소', style: 'cancel' },
      {
        text: '로그아웃',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            await authSessionService.signOut();
            router.replace('/login' as Href);
          })();
        },
      },
    ]);
  };

  const nickname = summary?.nickname || '회원';
  const sellerCopy = summary ? getSellerCardCopy(summary.seller) : null;

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.title}>마이페이지</Text>

        <View style={styles.profile}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{nickname.slice(0, 1)}</Text>
          </View>
          <View style={styles.profileText}>
            <Text style={styles.nickname}>{nickname}님, 안녕하세요</Text>
            <Text style={styles.description}>
              예약과 후기를 여기서 확인할 수 있어요.
            </Text>
          </View>
        </View>

        {loading ? (
          <View style={styles.sellerCard}>
            <ActivityIndicator color={COLORS.primary} />
          </View>
        ) : sellerCopy ? (
          <View style={styles.sellerCard}>
            <Text style={styles.sellerTitle}>{sellerCopy.title}</Text>
            <Text style={styles.sellerDescription}>
              {sellerCopy.description}
            </Text>
            {sellerCopy.actionLabel && sellerCopy.route ? (
              <Pressable
                style={styles.sellerButton}
                accessibilityRole="button"
                onPress={() => router.push(sellerCopy.route as Href)}
              >
                <Text style={styles.sellerButtonText}>
                  {sellerCopy.actionLabel}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {MENU_ITEMS.map((item) => (
          <Pressable
            style={styles.menu}
            key={item.label}
            onPress={() => {
              if (item.route) {
                router.push(item.route);
              }
            }}
          >
            <Text style={styles.menuText}>{item.label}</Text>
            <Text style={styles.arrow}>›</Text>
          </Pressable>
        ))}

        <Pressable
          style={styles.logoutBtn}
          onPress={handleLogout}
          accessibilityRole="button"
        >
          <Text style={styles.logoutText}>로그아웃</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scroll: {
    paddingBottom: 32,
  },
  title: {
    fontSize: 25,
    fontWeight: '900',
    margin: 20,
    color: COLORS.text,
  },
  profile: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    marginHorizontal: 20,
    backgroundColor: COLORS.primaryLight,
    borderRadius: 15,
    marginBottom: 12,
  },
  profileText: {
    flex: 1,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  avatarText: {
    color: COLORS.white,
    fontSize: 22,
    fontWeight: '800',
  },
  nickname: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
  },
  description: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 5,
  },
  sellerCard: {
    marginHorizontal: 20,
    marginBottom: 20,
    padding: 18,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  sellerTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
  },
  sellerDescription: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 6,
  },
  sellerButton: {
    marginTop: 14,
    paddingVertical: 12,
    borderRadius: 22,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
  },
  sellerButtonText: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.white,
  },
  menu: {
    height: 58,
    paddingHorizontal: 22,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  menuText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
  },
  arrow: {
    fontSize: 22,
    color: COLORS.textPlaceholder,
  },
  logoutBtn: {
    marginTop: 28,
    marginHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
  },
  logoutText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
});
