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
  created_at: string;
  seller_profiles?: { display_name: string } | { display_name: string }[] | null;
};