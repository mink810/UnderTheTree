import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { bookingService } from '@/features/booking/services/bookingService';
import {
  reservationHistoryService,
  reservationStatusLabel,
} from '@/features/booking/services/reservationHistoryService';
import { Booking } from '@/features/booking/types/booking.types';
import { ReservationHistoryItem } from '@/features/booking/types/reservationHistoryRow.types';
import { isUuid } from '@/features/seller/services/sellerAuthService';
import {
  canAccessBookingChat,
  canRequestCancel,
  getStatusBadgeLabel,
  getStatusSectionLabel,
} from '@/features/booking/utils/bookingStatus';
import { appAlert } from '@/utils/appAlert';
import { formatKoreanDateOnly } from '@/features/booking/utils/time';
import { COLORS } from '@/constants/colors';

/** BUY-016 예약 상세 정보 */
export default function BUY016Screen() {
  const router = useRouter();
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [history, setHistory] = useState<ReservationHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [canceling, setCanceling] = useState(false);

  useEffect(() => {
    let mounted = true;

    if (!bookingId) {
      setLoading(false);
      return;
    }

    void (async () => {
      const data = await bookingService.getBookingById(bookingId);
      if (!mounted) {
        return;
      }
      setBooking(data ?? null);

      if (data && isUuid(bookingId)) {
        const items = await reservationHistoryService.listByReservationId(
          bookingId
        );
        if (mounted) {
          setHistory(items);
        }
      }

      if (mounted) {
        setLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [bookingId, reloadKey]);

  if (loading) {
    return (
      <SafeAreaView style={styles.centered} edges={['top']}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </SafeAreaView>
    );
  }

  if (!booking) {
    return (
      <SafeAreaView style={styles.centered} edges={['top']}>
        <Text style={styles.error}>예약 정보를 찾을 수 없어요.</Text>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.backLink}>돌아가기</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const chatVisible =
    booking.status === 'CONFIRMED' || booking.status === 'COMPLETED';
  const chatAllowed = canAccessBookingChat(booking);
  const cancelAllowed = canRequestCancel(booking);

  const openChat = () => {
    if (!chatAllowed) {
      appAlert(
        '대화 불가',
        '대화 기간(데이트 종료 후 24시간)이 끝났어요. 지난 대화는 대화 탭에서 볼 수 있어요.'
      );
      return;
    }
    router.push({
      pathname: '/chat/[bookingId]',
      params: {
        bookingId: booking.id,
        sellerId: booking.sellerId,
        reservationNumber: booking.reservationNumber,
      },
    });
  };

  const confirmCancel = () => {
    appAlert('예약 취소', '예약을 취소할까요? 취소한 예약은 되돌릴 수 없어요.', [
      { text: '닫기', style: 'cancel' },
      {
        text: '취소 요청',
        style: 'destructive',
        onPress: async () => {
          setCanceling(true);
          try {
            await bookingService.requestCancel(booking.id);
            appAlert('취소 완료', '예약이 취소되었어요.');
          } catch (e) {
            appAlert(
              '취소 실패',
              e instanceof Error ? e.message : '잠시 후 다시 시도해 주세요.'
            );
          } finally {
            setCanceling(false);
            setReloadKey((k) => k + 1);
          }
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.back}>
          <Text style={styles.backIcon}>←</Text>
        </Pressable>
        <Text style={styles.title}>예약 상세</Text>
        <View style={styles.back} />
      </View>

      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
        <View style={styles.card}>
          <Text style={styles.section}>{getStatusSectionLabel(booking.status)}</Text>
          <Text style={styles.badge}>{getStatusBadgeLabel(booking)}</Text>
          <Text style={styles.number}>{booking.reservationNumber}</Text>

          <View style={styles.row}>
            <Image
              source={{ uri: booking.productImage }}
              style={styles.image}
            />
            <View style={styles.info}>
              <Text style={styles.product}>{booking.productName}</Text>
              <Text style={styles.seller}>
                {booking.sellerNickname}
                {booking.sellerAge > 0 ? ` · ${booking.sellerAge}세` : null}
              </Text>
            </View>
          </View>

          <View style={styles.lineRow}>
            <Text style={styles.label}>예약 날짜</Text>
            <Text style={styles.value}>{formatKoreanDateOnly(booking.date)}</Text>
          </View>
          <View style={styles.lineRow}>
            <Text style={styles.label}>예약 시간</Text>
            <Text style={styles.value}>
              {booking.startTime} ~ {booking.endTime}
            </Text>
          </View>
          <View style={styles.lineRow}>
            <Text style={styles.label}>결제 금액</Text>
            <Text style={[styles.value, styles.priceBold]}>
              {booking.totalAmount.toLocaleString('ko-KR')}원
            </Text>
          </View>
        </View>

        {chatVisible || cancelAllowed ? (
          <View style={styles.actions}>
            {chatVisible ? (
              <Pressable
                style={[styles.chatBtn, !chatAllowed && styles.btnDisabled]}
                onPress={openChat}
              >
                <Text style={styles.chatBtnText}>판매자와 대화하기</Text>
              </Pressable>
            ) : null}
            {cancelAllowed ? (
              <Pressable
                style={[styles.cancelBtn, canceling && styles.btnDisabled]}
                disabled={canceling}
                onPress={confirmCancel}
              >
                <Text style={styles.cancelBtnText}>
                  {booking.status === 'PENDING_APPROVAL'
                    ? '예약 요청 취소'
                    : '예약 취소 요청'}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {history.length > 0 ? (
          <View style={[styles.card, styles.historyCard]}>
            <Text style={styles.historyTitle}>상태 변경 이력</Text>
            {history.map((item, index) => (
              <View key={item.id} style={styles.historyRow}>
                <Text style={styles.historyStep}>
                  {item.previousStatus
                    ? `${reservationStatusLabel(item.previousStatus)} → `
                    : ''}
                  {reservationStatusLabel(item.newStatus)}
                </Text>
                <Text style={styles.historyTime}>
                  {new Date(item.changedAt).toLocaleString('ko-KR')}
                </Text>
                {item.reason ? (
                  <Text style={styles.historyReason}>{item.reason}</Text>
                ) : null}
                {index < history.length - 1 ? (
                  <View style={styles.historyDivider} />
                ) : null}
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  centered: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: {
    fontSize: 16,
    color: COLORS.textSecondary,
    marginBottom: 12,
  },
  backLink: {
    color: COLORS.primaryDark,
    fontWeight: '700',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 52,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
    backgroundColor: COLORS.surface,
  },
  back: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backIcon: {
    fontSize: 22,
    color: COLORS.text,
  },
  title: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.text,
  },
  body: {
    flex: 1,
  },
  bodyContent: {
    padding: 20,
    paddingBottom: 32,
    gap: 16,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 18,
  },
  section: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  badge: {
    marginTop: 8,
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.success,
  },
  number: {
    marginTop: 6,
    fontSize: 15,
    fontWeight: '900',
    color: COLORS.text,
    marginBottom: 16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  image: {
    width: 64,
    height: 64,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceGray,
  },
  info: {
    marginLeft: 12,
    flex: 1,
  },
  product: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.text,
  },
  seller: {
    marginTop: 4,
    fontSize: 13,
    color: COLORS.textMuted,
  },
  lineRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  label: {
    fontSize: 14,
    color: COLORS.textMuted,
  },
  value: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
  },
  priceBold: {
    fontWeight: '900',
    fontSize: 16,
  },
  actions: {
    gap: 10,
  },
  chatBtn: {
    height: 50,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.white,
  },
  cancelBtn: {
    height: 50,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  btnDisabled: {
    opacity: 0.5,
  },
  historyCard: {
    marginTop: 0,
  },
  historyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
    marginBottom: 12,
  },
  historyRow: {
    paddingVertical: 6,
  },
  historyStep: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  historyTime: {
    marginTop: 4,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  historyReason: {
    marginTop: 4,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  historyDivider: {
    height: 1,
    backgroundColor: COLORS.borderLight,
    marginTop: 10,
  },
});
