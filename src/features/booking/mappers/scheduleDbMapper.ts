import { AvailableSlot } from '../types/availability.types';
import { ScheduleRow } from '../types/scheduleRow.types';
import { formatDateKey, pad2 } from '../utils/time';

import { SellerScheduleSlot } from '@/features/seller/types/seller-schedule.types';

function localDateKeyFromIso(iso: string): string {
  const d = new Date(iso);
  return formatDateKey(d);
}

function localTimeFromIso(iso: string): string {
  const d = new Date(iso);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function localDateTimeToIso(dateKey: string, time: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm, 0, 0).toISOString();
}

export function mapScheduleRowToAvailableSlot(
  row: ScheduleRow
): AvailableSlot {
  return {
    id: row.schedule_id,
    sellerId: row.seller_id,
    date: localDateKeyFromIso(row.start_at),
    startTime: localTimeFromIso(row.start_at),
    endTime: localTimeFromIso(row.end_at),
    status: row.schedule_status === 'OPEN' ? 'AVAILABLE' : 'BLOCKED',
  };
}

export function mapScheduleRowToSellerSlot(
  row: ScheduleRow
): SellerScheduleSlot {
  const appStatus =
    row.schedule_status === 'OPEN' ? 'OPEN' : ('CLOSED' as const);

  return {
    id: row.schedule_id,
    sellerId: row.seller_id,
    date: localDateKeyFromIso(row.start_at),
    startTime: localTimeFromIso(row.start_at),
    endTime: localTimeFromIso(row.end_at),
    productId: '',
    status: appStatus,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}