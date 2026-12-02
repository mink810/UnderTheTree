import { supabase } from '@/services/supabase';

/**
 * 판매자 예약 관리 (SELL-019, SELL-021)
 * 모든 상태 변경은 서버 함수로 처리 — docs/supabase-seller-reservations.sql
 */

export type SellerReservationStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'CANCELED'
  | 'COMPLETED'
  | 'NO_SHOW'
  | 'EXPIRED';

export type SellerReservationCanceledBy =
  | 'BUYER'
  | 'SELLER_REJECT'
  | 'SELLER_CANCEL'
  | 'SYSTEM'
  | null;

export interface SellerReservation {
  id: string;
  buyerNickname: string;
  productName: string;
  startAt: string;
  endAt: string;
  totalPrice: number;
  status: SellerReservationStatus;
  buyerMet: boolean;
  sellerMet: boolean;
  canceledBy: SellerReservationCanceledBy;
  cancelReason: string | null;
  createdAt: string;
}

type Row = {
  reservation_id: string;
  buyer_nickname: string | null;
  product_name: string;
  start_at: string;
  end_at: string;
  total_price: number;
  reservation_status: SellerReservationStatus;
  buyer_met: boolean;
  seller_met: boolean;
  canceled_by: SellerReservationCanceledBy;
  cancel_reason: string | null;
  created_at: string;
};

const ERROR_MESSAGES: Record<string, string> = {
  NOT_AUTHENTICATED: '로그인이 필요해요.',
  RESERVATION_NOT_FOUND: '예약을 찾을 수 없어요.',
  NOT_PENDING: '이미 처리된 예약이에요. 목록을 새로고침해 주세요.',
  ALREADY_STARTED: '시작 시간이 지난 예약이에요.',
  REASON_REQUIRED: '사유를 입력해 주세요.',
  NOT_CANCELABLE: '확정된 예약만 취소할 수 있어요.',
  CANCEL_DEADLINE_PASSED:
    '예약일 3일 전까지만 취소할 수 있어요. 이후에는 고객센터로 문의해 주세요.',
  NOT_CONFIRMED: '확정된 예약만 만남 확인을 할 수 있어요.',
  MEETING_TOO_EARLY: '만남 확인은 시작 30분 전부터 할 수 있어요.',
  MEETING_WINDOW_CLOSED: '만남 확인 기간(종료 후 24시간)이 지났어요.',
};

function toError(error: { message?: string } | null): Error {
  const code = error?.message ?? '';
  return new Error(ERROR_MESSAGES[code] ?? '처리하지 못했어요. 잠시 후 다시 시도해 주세요.');
}

function mapRow(row: Row): SellerReservation {
  return {
    id: row.reservation_id,
    buyerNickname: row.buyer_nickname ?? '구매자',
    productName: row.product_name,
    startAt: row.start_at,
    endAt: row.end_at,
    totalPrice: Number(row.total_price ?? 0),
    status: row.reservation_status,
    buyerMet: Boolean(row.buyer_met),
    sellerMet: Boolean(row.seller_met),
    canceledBy: row.canceled_by ?? null,
    cancelReason: row.cancel_reason ?? null,
    createdAt: row.created_at,
  };
}

/** KST 날짜 (YYYY-MM-DD) */
function kstDateKey(d: Date): string {
  return new Date(d.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** 서버와 같은 기준: 오늘(KST) ≤ 예약일(KST) − 3일 */
export function canSellerCancel(r: SellerReservation, now: Date = new Date()): boolean {
  if (r.status !== 'CONFIRMED') {
    return false;
  }
  const deadline = new Date(r.startAt);
  deadline.setTime(deadline.getTime() - 3 * 24 * 60 * 60 * 1000);
  return kstDateKey(now) <= kstDateKey(deadline);
}

/** 서버와 같은 기준: 시작 30분 전 ~ 종료 24시간 후 */
export function canSellerConfirmMeeting(
  r: SellerReservation,
  now: Date = new Date()
): boolean {
  if (r.status !== 'CONFIRMED' || r.sellerMet) {
    return false;
  }
  const opens = new Date(r.startAt).getTime() - 30 * 60 * 1000;
  const closes = new Date(r.endAt).getTime() + 24 * 60 * 60 * 1000;
  return now.getTime() >= opens && now.getTime() <= closes;
}

export const sellerReservationService = {
  async listMine(): Promise<SellerReservation[]> {
    const { data, error } = await supabase.rpc('get_my_seller_reservations');
    if (error) {
      console.warn('[sellerReservationService.listMine]', error.message);
      throw toError(error);
    }
    return ((data ?? []) as Row[]).map(mapRow);
  },

  async approve(reservationId: string): Promise<void> {
    const { error } = await supabase.rpc('respond_to_reservation', {
      p_reservation_id: reservationId,
      p_approve: true,
      p_reason: null,
    });
    if (error) throw toError(error);
  },

  async reject(reservationId: string, reason: string): Promise<void> {
    const { error } = await supabase.rpc('respond_to_reservation', {
      p_reservation_id: reservationId,
      p_approve: false,
      p_reason: reason,
    });
    if (error) throw toError(error);
  },

  async cancel(reservationId: string, reason: string): Promise<void> {
    const { error } = await supabase.rpc('seller_cancel_reservation', {
      p_reservation_id: reservationId,
      p_reason: reason,
    });
    if (error) throw toError(error);
  },

  async confirmMeeting(reservationId: string): Promise<void> {
    const { error } = await supabase.rpc('confirm_meeting', {
      p_reservation_id: reservationId,
    });
    if (error) throw toError(error);
  },
};
