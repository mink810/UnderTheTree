import React from 'react';
import { Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { COLORS } from '@/constants/colors';
import { authSessionService } from '@/features/auth/services/authSessionService';
import { appAlert } from '@/utils/appAlert';
import { goBackOr } from '@/utils/goBackOr';

type SellerMyMenuRoute =
  | '/seller/profile'
  | '/seller/reservation-history'
  | '/seller/products'
  | '/seller/schedule'
  | '/seller/reservations'
  | '/seller/chats'
  | '/notifications'
  | '/seller/settings';

/** SELL-008 판매자 마이페이지 */
export default function SELL008Screen() {
  const router = useRouter();

  const menuItems: { label: string; route?: SellerMyMenuRoute }[] = [
    { label: '내 프로필', route: '/seller/profile' },
    { label: '예약 내역', route: '/seller/reservation-history' },
    { label: '판매 상품 관리', route: '/seller/products' },
    { label: '일정 관리', route: '/seller/schedule' },
    { label: '예약 관리', route: '/seller/reservations' },
    { label: '대화', route: '/seller/chats' },
    { label: '알림', route: '/notifications' },
    { label: '설정', route: '/seller/settings' },
  ];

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

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>마이페이지(판매자)</Text>

      <View style={styles.profile}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>?</Text>
        </View>

        <View>
          <Text style={styles.nickname}>판매자님, 안녕하세요</Text>
          <Text style={styles.description}>
            프로필과 판매 활동을 여기서 관리할 수 있어요.
          </Text>
        </View>
      </View>

      {menuItems.map((item) => (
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
        style={styles.switchBtn}
        onPress={() => goBackOr(router, '/my')}
        accessibilityRole="button"
      >
        <Text style={styles.switchText}>구매자 모드로 돌아가기</Text>
      </Pressable>

      <Pressable
        style={styles.logoutBtn}
        onPress={handleLogout}
        accessibilityRole="button"
      >
        <Text style={styles.logoutText}>로그아웃</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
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
    marginBottom: 20,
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
  switchBtn: {
    marginTop: 28,
    marginHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 24,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
  },
  switchText: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.white,
  },
  logoutBtn: {
    marginTop: 12,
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
