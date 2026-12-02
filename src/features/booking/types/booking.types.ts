export type BookingStatus =
  | 'PENDING_APPROVAL'
  | 'CONFIRMED'
  | 'COMPLETED'
  | 'CANCEL_REQUESTED'
  | 'CANCELLED'
  | 'REFUND_PENDING'
  | 'REFUNDED'
  | 'DISPUTED';

export interface Booking {
  id: string;
  reservationNumber: string;
  sellerId: string;
  sellerNickname: string;
  sellerAge: number;
  productId: string;
  productName: string;
  productImage: string;
  date: string;
  startTime: string;
  endTime: string;
  totalAmount: number;
  status: BookingStatus;
  reviewWritten: boolean;
  /** DB 예약만: 만남 확인 · 취소 정보 */
  startAt?: string;
  endAt?: string;
  buyerMet?: boolean;
  sellerMet?: boolean;
  canceledBy?: 'BUYER' | 'SELLER_REJECT' | 'SELLER_CANCEL' | 'SYSTEM' | null;
  cancelReason?: string | null;
}

export type ReservationTabKey = 'ALL' | 'UPCOMING' | 'COMPLETED' | 'CANCELLED';
