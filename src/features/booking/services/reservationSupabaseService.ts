import { supabase } from '@/services/supabase';

import { getSellerAges } from '@/features/seller/services/sellerAgeService';

import { mapReservationRowToBooking } from '../mappers/reservationDbMapper';
import { Booking } from '../types/booking.types';
import { ReservationRow } from '../types/reservationRow.types';

const RESERVATION_SELECT = `
  reservation_id,
  buyer_id,
  seller_id,
  product_id,
  schedule_id,
  product_name,
  start_at,
  end_at,
  duration_minutes,
  total_price,
  reservation_status,
  buyer_met_at,
  seller_met_at,
  canceled_by,
  cancel_reason,
  created_at,
  seller_profiles ( display_name )
`;

const SQL_FILE = 'docs/supabase-reservations-booking.sql';

const ERROR_TEXT: Record<string, string> = {
  NOT_AUTHENTICATED: '로그인이 필요해요. 다시 로그인해 주세요.',
  PROFILE_NOT_FOUND: '회원 정보를 찾을 수 없어요.',
  ACCOUNT_NOT_ACTIVE: '이용이 제한된 계정이에요.',
  SCHEDULE_NOT_FOUND: '선택한 시간을 찾을 수 없어요. 다른 시간을 선택해 주세요.',
  SCHEDULE_NOT_AVAILABLE: '선택한 시간이 방금 마감됐어요. 다른 시간을 선택해 주세요.',
  SCHEDULE_PAST: '이미 지난 시간은 예약할 수 없어요.',
  SELLER_NOT_ACTIVE: '지금은 예약을 받지 않는 판매자예요.',
  OWN_SCHEDULE: '본인 일정은 예약할 수 없어요.',
  PRODUCT_NOT_AVAILABLE: '판매가 중지된 상품이에요.',
  RESERVATION_NOT_FOUND: '예약을 찾을 수 없어요.',
  NOT_CANCELABLE: '이미 취소됐거나 완료된 예약이에요.',
  NOT_CONFIRMED: '판매자가 승인한 예약만 만남 확인을 할 수 있어요.',
  MEETING_TOO_EARLY: '만남 확인은 시작 30분 전부터 할 수 있어요.',
  MEETING_WINDOW_CLOSED: '만남 확인 기간(종료 후 24시간)이 지났어요.',
  ALREADY_STARTED: '시작 시간이 지난 예약은 취소할 수 없어요.',
};

export class ReservationError extends Error {}

function toReservationError(error: { code?: string; message?: string }): ReservationError {
  const msg = error.message ?? '';
  if (error.code === 'PGRST202' || /Could not find the function/i.test(msg)) {
    return new ReservationError(`서버 설정이 아직 안 되어 있어요. (${SQL_FILE} 실행 필요)`);
  }
  for (const [code, text] of Object.entries(ERROR_TEXT)) {
    if (msg.includes(code)) {
      return new ReservationError(text);
    }
  }
  return new ReservationError('처리하지 못했어요. 잠시 후 다시 시도해 주세요.');
}

async function requireBuyerId(): Promise<string | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

export const reservationSupabaseService = {
  /** 서버가 슬롯을 잠그고 가격·시간을 DB 값으로 정해 예약을 만듦 */
  async createReservation(input: {
    scheduleId: string;
    productId: string;
  }): Promise<string> {
    const { data, error } = await supabase.rpc('create_reservation', {
      p_schedule_id: input.scheduleId,
      p_product_id: input.productId,
    });
    if (error) {
      console.warn('[reservationSupabaseService.create]', error);
      throw toReservationError(error);
    }
    return (data as { reservation_id: string }).reservation_id;
  },

  async listMyReservations(
    reviewWrittenIds: Set<string>
  ): Promise<Booking[]> {
    const buyerId = await requireBuyerId();
    if (!buyerId) {
      return [];
    }

    // 기한 지난 승인 대기 → 만료, 둘 다 만남 확인 + 종료 → 이용 완료
    const settle = await supabase.rpc('settle_my_reservations');
    if (settle.error) {
      console.warn('[reservationSupabaseService.settle]', settle.error.message);
    }

    const { data, error } = await supabase
      .from('reservations')
      .select(RESERVATION_SELECT)
      .eq('buyer_id', buyerId)
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('[reservationSupabaseService.list]', error.message);
      return [];
    }

    const rows = data as ReservationRow[];
    const ages = await getSellerAges(rows.map((r) => r.seller_id));
    return rows.map((row) => ({
      ...mapReservationRowToBooking(row, reviewWrittenIds.has(row.reservation_id)),
      sellerAge: ages.get(row.seller_id) ?? 0,
    }));
  },

  async getReservationById(
    reservationId: string,
    reviewWrittenIds: Set<string>
  ): Promise<Booking | null> {
    const buyerId = await requireBuyerId();
    if (!buyerId) {
      return null;
    }

    const { data, error } = await supabase
      .from('reservations')
      .select(RESERVATION_SELECT)
      .eq('reservation_id', reservationId)
      .eq('buyer_id', buyerId)
      .maybeSingle();

    if (error || !data) {
      return null;
    }

    const row = data as ReservationRow;
    const ages = await getSellerAges([row.seller_id]);
    return {
      ...mapReservationRowToBooking(row, reviewWrittenIds.has(reservationId)),
      sellerAge: ages.get(row.seller_id) ?? 0,
    };
  },

  /** 구매자·판매자 공통: 만났어요 */
  async confirmMeeting(reservationId: string): Promise<void> {
    const { error } = await supabase.rpc('confirm_meeting', {
      p_reservation_id: reservationId,
    });
    if (error) {
      console.warn('[reservationSupabaseService.confirmMeeting]', error);
      throw toReservationError(error);
    }
  },

  /** 취소하면 슬롯은 서버가 다시 예약 가능으로 돌림 */
  async cancelReservation(reservationId: string): Promise<void> {
    const { error } = await supabase.rpc('cancel_my_reservation', {
      p_reservation_id: reservationId,
    });
    if (error) {
      console.warn('[reservationSupabaseService.cancel]', error);
      throw toReservationError(error);
    }
  },
};
