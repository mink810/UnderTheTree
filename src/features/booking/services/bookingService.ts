import { isUuid } from '@/features/seller/services/sellerAuthService';

import { Booking } from '../types/booking.types';

import { reviewSupabaseService } from '@/features/review/services/reviewSupabaseService';

import {
  ReservationError,
  reservationSupabaseService,
} from './reservationSupabaseService';

/** 후기 작성 직후 DB 재조회 전까지 화면에 반영하기 위한 로컬 캐시 */
const reviewWrittenIds = new Set<string>();

export const bookingService = {
  /** 결제 성공 후 호출. 실패하면 ReservationError(사용자용 메시지) */
  async createReservationFromCheckout(input: {
    sellerId: string;
    productId: string;
    scheduleId: string;
  }): Promise<string | null> {
    if (
      !isUuid(input.sellerId) ||
      !isUuid(input.productId) ||
      !isUuid(input.scheduleId)
    ) {
      return null;
    }

    return reservationSupabaseService.createReservation({
      scheduleId: input.scheduleId,
      productId: input.productId,
    });
  },

  /** 비로그인이면 빈 배열 */
  async getBookings(): Promise<Booking[]> {
    return reservationSupabaseService.listMyReservations(reviewWrittenIds);
  },

  /** 비로그인·없는 예약이면 undefined */
  async getBookingById(id: string): Promise<Booking | undefined> {
    if (!isUuid(id)) {
      return undefined;
    }

    const row = await reservationSupabaseService.getReservationById(
      id,
      reviewWrittenIds
    );
    if (!row) {
      return undefined;
    }

    const written =
      row.reviewWritten ||
      (await reviewSupabaseService.hasReviewForReservation(id));
    return { ...row, reviewWritten: written };
  },

  /** 실패하면 ReservationError(사용자용 메시지)를 던진다 */
  async requestCancel(bookingId: string): Promise<Booking | undefined> {
    if (!isUuid(bookingId)) {
      throw new ReservationError('예약을 찾을 수 없어요.');
    }

    await reservationSupabaseService.cancelReservation(bookingId);
    return this.getBookingById(bookingId);
  },

  async markReviewWritten(
    bookingId: string,
    reviewWritten: boolean
  ): Promise<Booking | undefined> {
    if (reviewWritten) {
      reviewWrittenIds.add(bookingId);
    } else {
      reviewWrittenIds.delete(bookingId);
    }

    return this.getBookingById(bookingId);
  },
};
