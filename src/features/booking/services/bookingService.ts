import { isUuid } from '@/features/seller/services/sellerAuthService';
import { supabase } from '@/services/supabase';

import { MOCK_BOOKINGS } from '../data/booking.mock';
import { Booking, BookingStatus } from '../types/booking.types';
import { CreateReservationInput } from '../mappers/reservationDbMapper';

import { reviewSupabaseService } from '@/features/review/services/reviewSupabaseService';

import { reservationSupabaseService } from './reservationSupabaseService';

const reviewWrittenIds = new Set<string>();
let mockStore = [...MOCK_BOOKINGS];

export const bookingService = {
  async createReservationFromCheckout(
    input: CreateReservationInput
  ): Promise<string | null> {
    if (
      !isUuid(input.sellerId) ||
      !isUuid(input.productId) ||
      !isUuid(input.scheduleId)
    ) {
      return null;
    }

    return reservationSupabaseService.createReservation(input);
  },

  async getBookings(): Promise<Booking[]> {
    const fromDb = await reservationSupabaseService.listMyReservations(
      reviewWrittenIds
    );
    if (fromDb.length > 0) {
      return fromDb;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      return fromDb;
    }

    return [...mockStore];
  },

  async getBookingById(id: string): Promise<Booking | undefined> {
    if (isUuid(id)) {
      const row = await reservationSupabaseService.getReservationById(
        id,
        reviewWrittenIds
      );
      if (row) {
        const written =
          row.reviewWritten ||
          (await reviewSupabaseService.hasReviewForReservation(id));
        return { ...row, reviewWritten: written };
      }
    }

    return mockStore.find((item) => item.id === id);
  },

  async requestCancel(bookingId: string): Promise<Booking | undefined> {
    if (isUuid(bookingId)) {
      const ok = await reservationSupabaseService.cancelReservation(bookingId);
      if (ok) {
        return this.getBookingById(bookingId);
      }
      return undefined;
    }

    const index = mockStore.findIndex((item) => item.id === bookingId);
    if (index < 0) {
      return undefined;
    }

    mockStore[index] = {
      ...mockStore[index],
      status: 'CANCEL_REQUESTED',
    };
    return mockStore[index];
  },

  async updateStatus(
    bookingId: string,
    status: BookingStatus
  ): Promise<Booking | undefined> {
    if (isUuid(bookingId)) {
      const dbStatus =
        status === 'CANCELLED' || status === 'CANCEL_REQUESTED'
          ? 'CANCELED'
          : status === 'COMPLETED'
            ? 'COMPLETED'
            : 'CONFIRMED';
      await reservationSupabaseService.setReservationStatus(
        bookingId,
        dbStatus as 'CANCELED' | 'CONFIRMED' | 'COMPLETED'
      );
      return this.getBookingById(bookingId);
    }

    const index = mockStore.findIndex((item) => item.id === bookingId);
    if (index < 0) {
      return undefined;
    }

    mockStore[index] = { ...mockStore[index], status };
    return mockStore[index];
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