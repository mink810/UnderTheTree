import * as Linking from 'expo-linking';
import { useRouter, type Href } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { COLORS } from '@/constants/colors';
import { appAlert } from '@/utils/appAlert';
import { supabase } from '@/services/supabase';

import { authPasswordResetService } from '../services/authPasswordResetService';
import { passwordPolicyMessage } from '../utils/signupValidation';

/** 비밀번호 재설정 메일 링크 진입 (딥링크) */
export default function COM004ResetPasswordScreen() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let mounted = true;

    const applyUrl = async (url: string | null) => {
      // 만료·사용된 링크: Supabase가 #error_code=otp_expired 등을 붙여 리다이렉트
      if (url && /[#?&]error(_code)?=/.test(url)) {
        if (mounted) {
          setSessionError(
            '재설정 링크가 만료되었거나 이미 사용되었어요. 비밀번호 찾기에서 다시 요청해 주세요.'
          );
        }
        return;
      }

      // 웹은 토큰 없이 직접 들어와도 현재 주소가 넘어오므로, 토큰이 없으면 링크 없음으로 처리
      if (!url || !url.includes('access_token=')) {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (session && mounted) {
          setReady(true);
          return;
        }
        if (mounted) {
          setSessionError(
            '재설정 링크가 없거나 만료되었어요. 비밀번호 찾기에서 다시 요청해 주세요.'
          );
        }
        return;
      }

      const ok =
        await authPasswordResetService.establishSessionFromRecoveryUrl(url);
      if (!mounted) {
        return;
      }
      if (ok) {
        setReady(true);
      } else {
        setSessionError(
          '링크를 해석하지 못했어요. 메일의 최신 링크로 다시 시도해 주세요.'
        );
      }
    };

    void Linking.getInitialURL().then((url) => void applyUrl(url));

    const subscription = Linking.addEventListener('url', (event) => {
      void applyUrl(event.url);
    });

    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  const handleSubmit = async () => {
    if (!ready || submitting) {
      return;
    }

    if (!password) {
      appAlert('비밀번호 재설정', '새 비밀번호를 입력해 주세요.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await authPasswordResetService.updatePasswordAfterRecovery(
        password,
        passwordConfirm
      );

      if (!result.ok) {
        appAlert('비밀번호 재설정', result.message);
        return;
      }

      appAlert(
        '비밀번호 변경 완료',
        '새 비밀번호로 로그인해 주세요.',
        [
          {
            text: '로그인',
            onPress: () => router.replace('/login' as Href),
          },
        ]
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (sessionError) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.centerBox}>
          <Text style={styles.title}>비밀번호 재설정</Text>
          <Text style={styles.errorText}>{sessionError}</Text>
          <Pressable
            style={styles.submitBtn}
            onPress={() => router.replace('/find-password' as Href)}
          >
            <Text style={styles.submitText}>비밀번호 찾기</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (!ready) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.centerBox}>
          <ActivityIndicator color={COLORS.primaryDark} size="large" />
          <Text style={styles.loadingText}>재설정 링크 확인 중…</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.title}>새 비밀번호 설정</Text>
          <Text style={styles.subtitle}>
            변경 후 다시 로그인해야 해요.
          </Text>

          <Text style={styles.label}>새 비밀번호</Text>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            placeholder="새 비밀번호"
            placeholderTextColor={COLORS.textPlaceholder}
            secureTextEntry
          />
          <Text style={styles.help}>{passwordPolicyMessage()}</Text>

          <Text style={styles.label}>비밀번호 확인</Text>
          <TextInput
            style={styles.input}
            value={passwordConfirm}
            onChangeText={setPasswordConfirm}
            placeholder="비밀번호 다시 입력"
            placeholderTextColor={COLORS.textPlaceholder}
            secureTextEntry
          />

          <Pressable
            style={[styles.submitBtn, submitting && styles.submitDisabled]}
            disabled={submitting}
            onPress={() => void handleSubmit()}
          >
            {submitting ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <Text style={styles.submitText}>비밀번호 저장</Text>
            )}
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.surfaceMuted },
  flex: { flex: 1 },
  scroll: {
    paddingHorizontal: 24,
    paddingTop: 32,
    paddingBottom: 40,
  },
  centerBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
    gap: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: '900',
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 20,
  },
  label: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.text,
    marginBottom: 8,
    marginTop: 6,
  },
  input: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 24,
    paddingHorizontal: 18,
    paddingVertical: 14,
    fontSize: 15,
    color: COLORS.text,
  },
  help: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 6,
    marginBottom: 16,
    lineHeight: 17,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: COLORS.textMuted,
  },
  errorText: {
    fontSize: 15,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
  },
  submitBtn: {
    backgroundColor: COLORS.primaryDark,
    borderRadius: 28,
    paddingVertical: 16,
    paddingHorizontal: 32,
    alignItems: 'center',
    marginTop: 24,
    alignSelf: 'stretch',
  },
  submitDisabled: {
    opacity: 0.7,
  },
  submitText: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.white,
    textAlign: 'center',
  },
});