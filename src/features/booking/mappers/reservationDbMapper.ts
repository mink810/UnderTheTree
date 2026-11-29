import { createReservationNumber } from '../utils/bookingComplete';
import { localDateTimeToIso } from './scheduleDbMapper';
import { Booking, BookingStatus } from '../types/booking.types';
import { ReservationRow } from '../types/reservationRow.types';
import { formatDateKey, pad2 } from '../utils/time';

const DEFAULT_PRODUCT_IMAGE =
  'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=600';

function displayNameFromRow(row: ReservationRow): string {
  const sp = row.seller_profiles;
  if (!sp) {
    return '판매자';
  }
  if (Array.isArray(sp)) {
    return sp[0]?.display_name ?? '판매자';
  }
  return sp.display_name;
}

function mapStatus(status: ReservationRow['reservation_status']): BookingStatus {
  switch (status) {
    case 'COMPLETED':
      return 'COMPLETED';
    case 'CANCELED':
    case 'EXPIRED':
      return 'CANCELLED';
    case 'NO_SHOW':
      return 'DISPUTED';
    case 'PENDING':
    case 'CONFIRMED':
    default:
      return 'CONFIRMED';
  }
}

function localDateKeyFromIso(iso: string): string {
  return formatDateKey(new Date(iso));
}

function localTimeFromIso(iso: string): string {
  const d = new Date(iso);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function mapReservationRowToBooking(
  row: ReservationRow,
  reviewWritten = false
): Booking {
  const date = localDateKeyFromIso(row.start_at);

  return {
    id: row.reservation_id,
    reservationNumber: createReservationNumber(date, row.reservation_id),
    sellerId: row.seller_id,
    sellerNickname: displayNameFromRow(row),
    sellerAge: 0,
    productId: row.product_id,
    productName: row.product_name,
    productImage: DEFAULT_PRODUCT_IMAGE,
    date,
    startTime: localTimeFromIso(row.start_at),
    endTime: localTimeFromIso(row.end_at),
    totalAmount: row.total_price,
    status: mapStatus(row.reservation_status),
    reviewWritten,
  };
}

export type CreateReservationInput = {
  sellerId: string;
  productId: string;
  scheduleId: string;
  productName: string;
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  totalPrice: number;
  status?: 'PENDING' | 'CONFIRMED';
};

export function buildReservationInsert(
  buyerId: string,
  input: CreateReservationInput
) {
  return {
    buyer_id: buyerId,
    seller_id: input.sellerId,
    product_id: input.productId,
    schedule_id: input.scheduleId,
    product_name: input.productName,
    start_at: localDateTimeToIso(input.date, input.startTime),
    end_at: localDateTimeToIso(input.date, input.endTime),
    duration_minutes: input.durationMinutes,
    total_price: input.totalPrice,
    reservation_status: input.status ?? 'CONFIRMED',
  };
}