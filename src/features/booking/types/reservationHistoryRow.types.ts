import { ReservationStatusDb } from './reservationRow.types';

export type ReservationHistoryRow = {
  history_id: string;
  reservation_id: string;
  previous_status: ReservationStatusDb | null;
  new_status: ReservationStatusDb;
  changed_by: string | null;
  change_reason: string | null;
  changed_at: string;
};

export type ReservationHistoryItem = {
  id: string;
  previousStatus: ReservationStatusDb | null;
  newStatus: ReservationStatusDb;
  changedAt: string;
  reason: string | null;
};