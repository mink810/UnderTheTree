import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { COLORS } from '@/constants/colors';

import { SellerReservation } from '../services/sellerReservationService';

export type SellerReservationAction = {
  label: string;
  tone: 'primary' | 'secondary' | 'success' | 'text';
  onPress: () => void;
  disabled?: boolean;
};

type Props = {
  reservation: SellerReservation;
  actions?: SellerReservationAction[];
  note?: string | null;
};

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** KST 기준 "12월 5일 (금) 14:00 ~ 15:00" */
export function formatReservationTime(startAt: string, endAt: string): string {
  const toKst = (iso: string) => new Date(new Date(iso).getTime() + 9 * 3600 * 1000);
  const s = toKst(startAt);
  const e = toKst(endAt);
  const hm = (d: Date) =>
    `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  return `${s.getUTCMonth() + 1}월 ${s.getUTCDate()}일 (${WEEKDAYS[s.getUTCDay()]}) ${hm(s)} ~ ${hm(e)}`;
}

export function getSellerStatusLabel(r: SellerReservation): string {
  switch (r.status) {
    case 'PENDING':
      return '승인 대기';
    case 'CONFIRMED':
      if (r.buyerMet && r.sellerMet) return '만남 확인 완료';
      return '예약 확정';
    case 'COMPLETED':
      return '이용 완료';
    case 'EXPIRED':
      return '승인 기한 만료';
    case 'NO_SHOW':
      return '노쇼';
    case 'CANCELED':
      if (r.canceledBy === 'SELLER_REJECT') return '거절함';
      if (r.canceledBy === 'SELLER_CANCEL') return '판매자 취소';
      if (r.canceledBy === 'SYSTEM') return '승인 기한 만료';
      return '구매자 취소';
    default:
      return r.status;
  }
}

export default function SellerReservationCard({ reservation: r, actions = [], note }: Props) {
  const label = getSellerStatusLabel(r);
  const highlight = r.status === 'PENDING' || r.status === 'CONFIRMED';

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.buyer}>{r.buyerNickname}</Text>
        <View style={[styles.badge, highlight && styles.badgeOn]}>
          <Text style={[styles.badgeText, highlight && styles.badgeTextOn]}>{label}</Text>
        </View>
      </View>
      <Text style={styles.product}>{r.productName}</Text>
      <Text style={styles.time}>{formatReservationTime(r.startAt, r.endAt)}</Text>
      <Text style={styles.price}>{r.totalPrice.toLocaleString('ko-KR')}원</Text>

      {r.status === 'CONFIRMED' && (r.buyerMet || r.sellerMet) ? (
        <Text style={styles.note}>
          만남 확인 · 구매자 {r.buyerMet ? '✓' : '대기'} · 나 {r.sellerMet ? '✓' : '대기'}
        </Text>
      ) : null}
      {r.cancelReason ? <Text style={styles.note}>사유: {r.cancelReason}</Text> : null}
      {note ? <Text style={styles.note}>{note}</Text> : null}

      {actions.length > 0 ? (
        <View style={styles.actions}>
          {actions.map((a) => (
            <Pressable
              key={a.label}
              onPress={a.onPress}
              disabled={a.disabled}
              style={[
                a.tone === 'text' ? styles.textBtn : styles.btn,
                a.tone === 'primary' && styles.btnPrimary,
                a.tone === 'success' && styles.btnSuccess,
                a.tone === 'secondary' && styles.btnSecondary,
                a.disabled && styles.disabled,
              ]}
            >
              <Text
                style={
                  a.tone === 'text'
                    ? styles.textBtnLabel
                    : a.tone === 'secondary'
                      ? styles.btnTextDark
                      : styles.btnText
                }
              >
                {a.label}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    marginBottom: 12,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  buyer: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceGray,
  },
  badgeOn: { backgroundColor: COLORS.primaryLight },
  badgeText: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted },
  badgeTextOn: { color: COLORS.primaryDark },
  product: { marginTop: 8, fontSize: 14, fontWeight: '700', color: COLORS.text },
  time: { marginTop: 4, fontSize: 13, color: COLORS.textSecondary, fontWeight: '600' },
  price: { marginTop: 4, fontSize: 14, fontWeight: '900', color: COLORS.text },
  note: { marginTop: 8, fontSize: 12, lineHeight: 18, color: COLORS.textSecondary },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  btn: {
    flex: 1,
    minWidth: '40%',
    height: 42,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnPrimary: { backgroundColor: COLORS.primaryDark },
  btnSuccess: { backgroundColor: COLORS.success },
  btnSecondary: { borderWidth: 1, borderColor: COLORS.borderDark, backgroundColor: COLORS.surface },
  btnText: { fontSize: 13, fontWeight: '800', color: COLORS.white },
  btnTextDark: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  textBtn: { width: '100%', paddingVertical: 6, alignItems: 'center' },
  textBtnLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textMuted,
    textDecorationLine: 'underline',
  },
  disabled: { opacity: 0.5 },
});
