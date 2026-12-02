export type ReservationStatusDb =
  | 'PENDING'
  | 'CONFIRMED'
  | 'CANCELED'
  | 'COMPLETED'
  | 'NO_SHOW'
  | 'EXPIRED';

export type ReservationRow = {
  reservation_id: string;
  buyer_id: string;
  seller_id: string;
  product_id: string;
  schedule_id: string;
  product_name: string;
  start_at: string;
  end_at: string;
  duration_minutes: number;
  total_price: number;
  reservation_status: ReservationStatusDb;
  buyer_met_at?: string | null;
  seller_met_at?: string | null;
  canceled_by?: 'BUYER' | 'SELLER_REJECT' | 'SELLER_CANCEL' | 'SYSTEM' | null;
  cancel_reason?: string | null;
  created_at: string;
  seller_profiles?: { display_name: string } | { display_name: string }[] | null;
};