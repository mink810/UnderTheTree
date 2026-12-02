import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';

import { COLORS } from '@/constants/colors';
import { appAlert } from '@/utils/appAlert';

import ReasonInputModal from '../components/ReasonInputModal';
import SellerReservationCard, {
  formatReservationTime,
  SellerReservationAction,
} from '../components/SellerReservationCard';
import {
  canSellerCancel,
  canSellerConfirmMeeting,
  SellerReservation,
  sellerReservationService,
} from '../services/sellerReservationService';

type ReasonTarget = { kind: 'reject' | 'cancel'; reservation: SellerReservation } | null;

/**
 * SELL-021 예약 승인 및 거절 (마이 — 예약 관리)
 * - 승인 대기: 승인 / 거절(사유 필수, 슬롯 다시 열림)
 * - 확정: 만났어요(양쪽 확인 + 종료 후 이용 완료), 취소(예약일 3일 전까지, 사유 필수)
 */
export default function SELL021Screen() {
  const router = useRouter();
  const [items, setItems] = useState<SellerReservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reasonTarget, setReasonTarget] = useState<ReasonTarget>(null);

  const load = useCallback(async () => {
    try {
      const list = await sellerReservationService.listMine();
      setItems(list);
      setLoadError(null);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : '예약을 불러오지 못했어요.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/seller/my');
    }
  };

  const run = async (id: string, task: () => Promise<void>, failTitle: string) => {
    setBusyId(id);
    try {
      await task();
      await load();
    } catch (e) {
      appAlert(failTitle, e instanceof Error ? e.message : '잠시 후 다시 시도해 주세요.');
      await load();
    } finally {
      setBusyId(null);
    }
  };

  const approve = (r: SellerReservation) => {
    appAlert(
      '예약 승인',
      `${r.buyerNickname}님의 예약을 승인할까요?\n${formatReservationTime(r.startAt, r.endAt)}`,
      [
        { text: '닫기', style: 'cancel' },
        {
          text: '승인',
          onPress: () =>
            run(r.id, () => sellerReservationService.approve(r.id), '승인 실패'),
        },
      ]
    );
  };

  const confirmMeeting = (r: SellerReservation) => {
    appAlert(
      '만남 확인',
      `${r.buyerNickname}님을 만나셨나요? 양쪽 모두 확인하면 데이트 시간이 끝난 뒤 이용 완료로 처리돼요.`,
      [
        { text: '닫기', style: 'cancel' },
        {
          text: '만났어요',
          onPress: () =>
            run(r.id, () => sellerReservationService.confirmMeeting(r.id), '만남 확인 실패'),
        },
      ]
    );
  };

  const showCancelBlocked = () => {
    appAlert(
      '취소 불가',
      '예약일 3일 전이 지나 앱에서 취소할 수 없어요. 부득이한 경우 고객센터로 문의해 주세요.'
    );
  };

  const pending = items.filter((r) => r.status === 'PENDING');
  const confirmed = items.filter((r) => r.status === 'CONFIRMED');

  const pendingActions = (r: SellerReservation): SellerReservationAction[] => [
    {
      label: '거절',
      tone: 'secondary',
      disabled: busyId === r.id,
      onPress: () => setReasonTarget({ kind: 'reject', reservation: r }),
    },
    {
      label: '승인',
      tone: 'primary',
      disabled: busyId === r.id,
      onPress: () => approve(r),
    },
  ];

  const confirmedActions = (r: SellerReservation): SellerReservationAction[] => {
    const list: SellerReservationAction[] = [
      {
        label: '대화하기',
        tone: 'primary',
        onPress: () =>
          router.push({
            pathname: '/seller/chat/[reservationId]',
            params: { reservationId: r.id },
          }),
      },
    ];
    if (canSellerConfirmMeeting(r)) {
      list.push({
        label: r.buyerMet ? '만났어요 (구매자 확인 완료)' : '만났어요',
        tone: 'success',
        disabled: busyId === r.id,
        onPress: () => confirmMeeting(r),
      });
    }
    list.push({
      label: '예약 취소',
      tone: 'text',
      disabled: busyId === r.id,
      onPress: () =>
        canSellerCancel(r)
          ? setReasonTarget({ kind: 'cancel', reservation: r })
          : showCancelBlocked(),
    });
    return list;
  };

  const submitReason = async (reason: string) => {
    if (!reasonTarget) return;
    const { kind, reservation } = reasonTarget;
    if (kind === 'reject') {
      await sellerReservationService.reject(reservation.id, reason);
    } else {
      await sellerReservationService.cancel(reservation.id, reason);
    }
    await load();
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={goBack} style={styles.back}>
          <Text style={styles.backText}>←</Text>
        </Pressable>
        <Text style={styles.title}>예약 관리</Text>
        <Pressable
          onPress={() => router.push('/seller/reservation-history')}
          style={styles.headerLink}
        >
          <Text style={styles.headerLinkText}>지난 내역</Text>
        </Pressable>
      </View>

      {loading ? (
        <ActivityIndicator style={styles.loader} color={COLORS.primaryDark} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.body}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
            />
          }
        >
          {loadError ? <Text style={styles.error}>{loadError}</Text> : null}

          <Text style={styles.sectionTitle}>승인 대기 {pending.length}</Text>
          <Text style={styles.sectionHint}>
            시작 시간까지 승인하지 않으면 자동으로 만료돼요.
          </Text>
          {pending.length === 0 ? (
            <Text style={styles.empty}>승인을 기다리는 예약이 없어요.</Text>
          ) : (
            pending.map((r) => (
              <SellerReservationCard key={r.id} reservation={r} actions={pendingActions(r)} />
            ))
          )}

          <Text style={[styles.sectionTitle, styles.sectionGap]}>
            확정된 예약 {confirmed.length}
          </Text>
          <Text style={styles.sectionHint}>
            만남 확인은 시작 30분 전부터 가능해요. 취소는 예약일 3일 전까지만 사유를 입력해 할 수 있어요.
          </Text>
          {confirmed.length === 0 ? (
            <Text style={styles.empty}>확정된 예약이 없어요.</Text>
          ) : (
            confirmed.map((r) => (
              <SellerReservationCard
                key={r.id}
                reservation={r}
                actions={confirmedActions(r)}
              />
            ))
          )}
        </ScrollView>
      )}

      <ReasonInputModal
        key={reasonTarget ? `${reasonTarget.kind}-${reasonTarget.reservation.id}` : 'none'}
        visible={reasonTarget !== null}
        title={reasonTarget?.kind === 'reject' ? '예약 거절' : '예약 취소'}
        description={
          reasonTarget?.kind === 'reject'
            ? '거절 사유는 구매자에게 보여요. 이 시간은 다시 예약 가능으로 열려요.'
            : '취소 사유는 구매자에게 보여요. 이 시간은 다시 열리지 않아요.'
        }
        confirmLabel={reasonTarget?.kind === 'reject' ? '거절하기' : '취소하기'}
        onClose={() => setReasonTarget(null)}
        onSubmit={submitReason}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 12,
  },
  back: { width: 72, padding: 8 },
  backText: { fontSize: 22, color: COLORS.text },
  title: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  headerLink: { width: 72, padding: 8, alignItems: 'flex-end' },
  headerLinkText: { fontSize: 13, fontWeight: '700', color: COLORS.primaryDark },
  loader: { marginTop: 40 },
  body: { padding: 16, paddingBottom: 40 },
  error: { color: '#DC2626', marginBottom: 12 },
  sectionTitle: { fontSize: 16, fontWeight: '900', color: COLORS.text },
  sectionGap: { marginTop: 24 },
  sectionHint: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 4,
    marginBottom: 12,
    lineHeight: 17,
  },
  empty: { fontSize: 13, color: COLORS.textSecondary, paddingVertical: 16, textAlign: 'center' },
});
