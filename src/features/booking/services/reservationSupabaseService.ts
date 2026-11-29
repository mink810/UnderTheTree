import { supabase } from '@/services/supabase';

import {
  buildReservationInsert,
  CreateReservationInput,
  mapReservationRowToBooking,
} from '../mappers/reservationDbMapper';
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
  created_at,
  seller_profiles ( display_name )
`;

async function requireBuyerId(): Promise<string | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

export const reservationSupabaseService = {
  async createReservation(
    input: CreateReservationInput
  ): Promise<string | null> {
    const buyerId = await requireBuyerId();
    if (!buyerId) {
      return null;
    }

    const { data, error } = await supabase
      .from('reservations')
      .insert(buildReservationInsert(buyerId, input))
      .select('reservation_id')
      .single();

    if (error) {
      console.warn('[reservationSupabaseService.create]', error.message);
      return null;
    }

    return data.reservation_id as string;
  },

  async listMyReservations(
    reviewWrittenIds: Set<string>
  ): Promise<Booking[]> {
    const buyerId = await requireBuyerId();
    if (!buyerId) {
      return [];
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

    return (data as ReservationRow[]).map((row) =>
      mapReservationRowToBooking(row, reviewWrittenIds.has(row.reservation_id))
    );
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

    return mapReservationRowToBooking(
      data as ReservationRow,
      reviewWrittenIds.has(reservationId)
    );
  },

  async cancelReservation(reservationId: string): Promise<boolean> {
    const buyerId = await requireBuyerId();
    if (!buyerId) {
      return false;
    }

    const { error } = await supabase
      .from('reservations')
      .update({
        reservation_status: 'CANCELED',
        updated_at: new Date().toISOString(),
      })
      .eq('reservation_id', reservationId)
      .eq('buyer_id', buyerId);

    return !error;
  },

  async setReservationStatus(
    reservationId: string,
    status: 'CANCELED' | 'CONFIRMED' | 'COMPLETED'
  ): Promise<boolean> {
    const { error } = await supabase
      .from('reservations')
      .update({
        reservation_status: status,
        updated_at: new Date().toISOString(),
      })
      .eq('reservation_id', reservationId);

    return !error;
  },
};