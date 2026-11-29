import { useRouter, type Href } from 'expo-router';
import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { COLORS } from '@/constants/colors';

/** 이메일 인증 미사용 — 딥링크 진입 시 안내 */
export default function COM005EmailConfirmScreen() {
  const router = useRouter();

  useEffect(() => {
    const t = setTimeout(() => {
      router.replace('/login' as Href);
    }, 100);
    return () => clearTimeout(t);
  }, [router]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.center}>
        <Text style={styles.title}>이메일 인증</Text>
        <Text style={styles.body}>
          현재 서비스에서는 이메일 링크 인증을 사용하지 않아요.{'\n'}
          Supabase에서 Confirm email을 끈 뒤 회원가입·로그인해 주세요.
        </Text>
        <Pressable
          style={styles.btn}
          onPress={() => router.replace('/login' as Href)}
        >
          <Text style={styles.btnText}>로그인으로</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.surfaceMuted },
  center: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    alignItems: 'center',
    gap: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: '900',
    color: COLORS.text,
  },
  body: {
    fontSize: 15,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
  },
  btn: {
    marginTop: 8,
    backgroundColor: COLORS.primaryDark,
    borderRadius: 28,
    paddingVertical: 14,
    paddingHorizontal: 32,
  },
  btnText: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.white,
  },
});