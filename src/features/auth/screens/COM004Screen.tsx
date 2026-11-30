import { useRouter, type Href } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { COLORS } from '@/constants/colors';
import { appAlert } from '@/utils/appAlert';

import { authPasswordResetService } from '../services/authPasswordResetService';

/** COM-004 비밀번호 찾기 */
export default function COM004Screen() {
  const router = useRouter();
  const [loginId, setLoginId] = useState('');
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (submitting) {
      return;
    }

    setSubmitting(true);
    try {
      const result = await authPasswordResetService.requestResetByLoginIdAndEmail(
        loginId,
        email
      );

      if (!result.ok) {
        appAlert('비밀번호 찾기', result.message);
        return;
      }

      appAlert('비밀번호 찾기', result.message, [
        {
          text: '로그인으로',
          onPress: () => router.replace('/login' as Href),
        },
        { text: '확인', style: 'cancel' },
      ]);
    } finally {
      setSubmitting(false);
    }
  };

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
          <Pressable onPress={() => router.back()} style={styles.back}>
            <Text style={styles.backText}>←</Text>
          </Pressable>

          <Text style={styles.title}>비밀번호 찾기</Text>
          <Text style={styles.subtitle}>
            가입할 때 등록한 아이디와 이메일을 입력하면, 비밀번호 재설정
            링크를 보내드려요.
          </Text>

          <Text style={styles.label}>아이디</Text>
          <TextInput
            style={styles.input}
            value={loginId}
            onChangeText={setLoginId}
            placeholder="아이디를 입력해 주세요."
            placeholderTextColor={COLORS.textPlaceholder}
            autoCapitalize="none"
            autoCorrect={false}
          />

          <Text style={styles.label}>이메일</Text>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            placeholder="가입 시 사용한 이메일"
            placeholderTextColor={COLORS.textPlaceholder}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
          />

          <Text style={styles.help}>
            메일의 링크를 누르면 앱에서 새 비밀번호를 설정할 수 있어요. 메일이
            안 보이면 스팸함을 확인해 주세요.
          </Text>

          <Pressable
            style={[styles.submitBtn, submitting && styles.submitDisabled]}
            disabled={submitting}
            onPress={() => void handleSubmit()}
          >
            {submitting ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <Text style={styles.submitText}>재설정 링크 받기</Text>
            )}
          </Pressable>

          <Pressable
            style={styles.loginLinkBtn}
            onPress={() => router.replace('/login' as Href)}
          >
            <Text style={styles.loginLinkText}>로그인으로 돌아가기</Text>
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
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  back: {
    width: 44,
    height: 44,
    justifyContent: 'center',
  },
  backText: {
    fontSize: 22,
    color: COLORS.text,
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
    marginBottom: 4,
  },
  help: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 12,
    marginBottom: 20,
    lineHeight: 18,
  },
  submitBtn: {
    backgroundColor: COLORS.primaryDark,
    borderRadius: 28,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  submitDisabled: {
    opacity: 0.7,
  },
  submitText: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.white,
  },
  loginLinkBtn: {
    marginTop: 20,
    alignItems: 'center',
    paddingVertical: 12,
  },
  loginLinkText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
});