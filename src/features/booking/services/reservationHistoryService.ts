import { supabase } from '@/services/supabase';

import {
  ReservationHistoryItem,
  ReservationHistoryRow,
} from '../types/reservationHistoryRow.types';

const STATUS_LABEL: Record<string, string> = {
  PENDING: '접수 대기',
  CONFIRMED: '예약 확정',
  CANCELED: '예약 취소',
  COMPLETED: '이용 완료',
  NO_SHOW: '노쇼',
  EXPIRED: '만료',
};

export function reservationStatusLabel(status: string): string {
  return STATUS_LABEL[status] ?? status;
}

export const reservationHistoryService = {
  async listByReservationId(
    reservationId: string
  ): Promise<ReservationHistoryItem[]> {
    const { data, error } = await supabase
      .from('reservation_history')
      .select(
        'history_id, reservation_id, previous_status, new_status, changed_by, change_reason, changed_at'
      )
      .eq('reservation_id', reservationId)
      .order('changed_at', { ascending: true });

    if (error) {
      console.warn('[reservationHistoryService.list]', error.message);
      return [];
    }

    return (data as ReservationHistoryRow[]).map((row) => ({
      id: row.history_id,
      previousStatus: row.previous_status,
      newStatus: row.new_status,
      changedAt: row.changed_at,
      reason: row.change_reason,
    }));
  },
};