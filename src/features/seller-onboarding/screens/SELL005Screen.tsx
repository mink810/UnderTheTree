import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, type Href } from 'expo-router';

import { COLORS } from '@/constants/colors';

import { useSellerApplication } from '../hooks/useSellerApplication';
import { SellerApplicationStatus } from '../types/sellerOnboarding.types';

const STATUS_TEXT: Record<
  SellerApplicationStatus,
  { label: string; description: string }
> = {
  NOT_APPLIED: {
    label: '신청 전',
    description: '아직 판매자 신청을 하지 않았어요.',
  },
  PENDING: {
    label: '심사 중',
    description: '관리자가 신청 내용을 확인하고 있어요. 결과가 나오면 알려드릴게요.',
  },
  NEED_MORE_INFO: {
    label: '추가 정보 필요',
    description: '심사에 필요한 정보가 더 있어요. 아래 안내를 확인해 주세요.',
  },
  APPROVED: {
    label: '승인 완료',
    description: '판매자 활동을 시작할 수 있어요.',
  },
  REJECTED: {
    label: '반려',
    description: '신청이 반려되었어요. 사유를 확인하고 정보를 수정해 다시 신청할 수 있어요.',
  },
};

function formatDate(iso?: string): string | null {
  if (!iso) {
    return null;
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return null;
  }
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

/** SELL-005 판매자 심사 진행 상태 */
export default function SELL005Screen() {
  const router = useRouter();
  const { application, loading } = useSellerApplication();

  if (loading || !application) {
    return (
      <SafeAreaView style={styles.centered} edges={['top']}>
        <ActivityIndicator color={COLORS.primary} />
      </SafeAreaView>
    );
  }

  const text = STATUS_TEXT[application.status];
  const appliedAt = formatDate(application.appliedAt);
  const reviewedAt = formatDate(application.reviewedAt);
  const canReapply =
    application.status === 'REJECTED' ||
    application.status === 'NEED_MORE_INFO' ||
    application.status === 'NOT_APPLIED';

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Pressable onPress={() => router.back()} style={styles.back}>
        <Text style={styles.backText}>←</Text>
      </Pressable>
      <View style={styles.body}>
        <Text style={styles.title}>심사 진행 상태</Text>

        <View style={styles.card}>
          <Text style={styles.status}>{text.label}</Text>
          <Text style={styles.description}>{text.description}</Text>
          {appliedAt ? <Text style={styles.meta}>신청일 {appliedAt}</Text> : null}
          {reviewedAt ? <Text style={styles.meta}>심사일 {reviewedAt}</Text> : null}
        </View>

        {application.rejectionReason ? (
          <View style={styles.reasonBox}>
            <Text style={styles.reasonTitle}>
              {application.status === 'NEED_MORE_INFO' ? '요청 사항' : '반려 사유'}
            </Text>
            <Text style={styles.reasonText}>{application.rejectionReason}</Text>
          </View>
        ) : null}

        {canReapply ? (
          <Pressable
            style={styles.primaryBtn}
            onPress={() =>
              router.replace('/seller-onboarding/verification' as Href)
            }
          >
            <Text style={styles.primaryText}>정보 수정 후 다시 신청</Text>
          </Pressable>
        ) : null}

        {application.status === 'APPROVED' ? (
          <Pressable
            style={styles.primaryBtn}
            onPress={() => router.replace('/seller-onboarding/complete' as Href)}
          >
            <Text style={styles.primaryText}>판매자 시작하기</Text>
          </Pressable>
        ) : null}

        <Pressable
          style={styles.secondaryBtn}
          onPress={() => router.replace('/home' as Href)}
        >
          <Text style={styles.secondaryText}>홈으로</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.background,
  },
  back: { padding: 16 },
  backText: { fontSize: 22, color: COLORS.text },
  body: { paddingHorizontal: 24, gap: 14 },
  title: { fontSize: 22, fontWeight: '900', color: COLORS.text },
  card: {
    backgroundColor: COLORS.primaryLight,
    borderRadius: 16,
    padding: 18,
    gap: 6,
  },
  status: { fontSize: 18, fontWeight: '800', color: COLORS.primaryDark },
  description: { fontSize: 14, color: COLORS.textSecondary, lineHeight: 20 },
  meta: { fontSize: 12, color: COLORS.textMuted },
  reasonBox: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    padding: 16,
    backgroundColor: COLORS.surface,
    gap: 6,
  },
  reasonTitle: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  reasonText: { fontSize: 14, color: COLORS.textSecondary, lineHeight: 20 },
  primaryBtn: {
    marginTop: 6,
    backgroundColor: COLORS.primaryDark,
    borderRadius: 28,
    paddingVertical: 15,
    alignItems: 'center',
  },
  primaryText: { fontSize: 16, fontWeight: '800', color: COLORS.white },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 28,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: COLORS.surface,
  },
  secondaryText: { fontSize: 15, fontWeight: '700', color: COLORS.textSecondary },
});
