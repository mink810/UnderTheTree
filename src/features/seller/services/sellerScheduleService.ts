import { scheduleSupabaseService } from '@/features/booking/services/scheduleSupabaseService';
import { supabase } from '@/services/supabase';

import { getMySellerProfileId } from './sellerAuthService';
import { SellerScheduleSlot, SellerSlotStatus } from '../types/seller-schedule.types';

/**
 * 판매자 일정(seller_schedules) — 로그인한 판매자 본인 일정만.
 * DB 상태는 OPEN / CLOSED 뿐이라, 예약이 걸린 슬롯은 reservations를 보고
 * 화면용 상태(RESERVED / COMPLETED)로 바꿔서 보여줌.
 */

async function requireMySellerId(): Promise<string> {
  const id = await getMySellerProfileId();
  if (!id) {
    throw new Error('NOT_SELLER');
  }
  return id;
}

/** schedule_id → 화면 상태 (진행 중 예약이 있는 슬롯만) */
async function reservedStatusBySchedule(
  sellerId: string
): Promise<Map<string, SellerSlotStatus>> {
  const map = new Map<string, SellerSlotStatus>();
  const { data, error } = await supabase
    .from('reservations')
    .select('schedule_id, reservation_status')
    .eq('seller_id', sellerId)
    .in('reservation_status', ['PENDING', 'CONFIRMED', 'COMPLETED']);

  if (error) {
    console.warn('[sellerScheduleService] reservations', error.message);
    return map;
  }

  for (const row of (data ?? []) as {
    schedule_id: string | null;
    reservation_status: string;
  }[]) {
    if (!row.schedule_id) {
      continue;
    }
    const status: SellerSlotStatus =
      row.reservation_status === 'COMPLETED' ? 'COMPLETED' : 'RESERVED';
    // 진행 중 예약이 이용 완료보다 우선
    if (map.get(row.schedule_id) !== 'RESERVED') {
      map.set(row.schedule_id, status);
    }
  }
  return map;
}

/** DB 오류를 화면에서 쓰는 코드로 */
function toAppError(e: unknown): Error {
  const err = e as { code?: string; message?: string } | null;
  const msg = err?.message ?? '';
  if (msg === 'DUPLICATE_SLOT' || err?.code === '23P01' || /overlap/i.test(msg)) {
    return new Error('DUPLICATE_SLOT');
  }
  if (msg.includes('SCHEDULE_RESERVED')) {
    return new Error('NOT_EDITABLE');
  }
  if (err?.code === '42501' || /row-level security/i.test(msg)) {
    return new Error('NOT_ALLOWED');
  }
  if (err?.code === '23514' || /chk_schedule_time/.test(msg)) {
    return new Error('INVALID_TIME');
  }
  return e instanceof Error ? e : new Error('UNKNOWN');
}

async function findMine(slotId: string): Promise<SellerScheduleSlot> {
  const slots = await sellerScheduleService.listSlots();
  const slot = slots.find((s) => s.id === slotId);
  if (!slot) {
    throw new Error('NOT_FOUND');
  }
  return slot;
}

export const sellerScheduleService = {
  async listSlots(): Promise<SellerScheduleSlot[]> {
    const sellerId = await getMySellerProfileId();
    if (!sellerId) {
      return [];
    }
    const [slots, reserved] = await Promise.all([
      scheduleSupabaseService.listSchedulesForSeller(sellerId),
      reservedStatusBySchedule(sellerId),
    ]);
    return slots.map((s) => {
      const status = reserved.get(s.id);
      return status ? { ...s, status } : s;
    });
  },

  async listByDate(dateKey: string): Promise<SellerScheduleSlot[]> {
    const list = await this.listSlots();
    return list
      .filter((s) => s.date === dateKey)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  },

  async openSlot(input: {
    date: string;
    startTime: string;
    endTime: string;
  }): Promise<SellerScheduleSlot> {
    const sellerId = await requireMySellerId();
    try {
      return await scheduleSupabaseService.insertOpenSchedule({
        sellerId,
        date: input.date,
        startTime: input.startTime,
        endTime: input.endTime,
      });
    } catch (e) {
      throw toAppError(e);
    }
  },

  async updateOpenSlot(
    slotId: string,
    patch: { startTime: string; endTime: string }
  ): Promise<void> {
    const existing = await findMine(slotId);
    if (existing.status !== 'OPEN') {
      throw new Error('NOT_EDITABLE');
    }
    try {
      await scheduleSupabaseService.updateOpenSchedule(slotId, {
        date: existing.date,
        startTime: patch.startTime,
        endTime: patch.endTime,
      });
    } catch (e) {
      throw toAppError(e);
    }
  },

  async setSlotStatus(slotId: string, status: 'OPEN' | 'CLOSED'): Promise<void> {
    const existing = await findMine(slotId);
    if (
      status === 'OPEN' &&
      (existing.status === 'RESERVED' || existing.status === 'COMPLETED')
    ) {
      throw new Error('NOT_EDITABLE');
    }
    try {
      await scheduleSupabaseService.setScheduleStatus(slotId, status);
    } catch (e) {
      throw toAppError(e);
    }
  },

  async deleteSlot(slotId: string): Promise<void> {
    const existing = await findMine(slotId);
    if (existing.status === 'RESERVED' || existing.status === 'COMPLETED') {
      throw new Error('NOT_DELETABLE');
    }
    try {
      await scheduleSupabaseService.deleteSchedule(slotId);
    } catch (e) {
      const mapped = toAppError(e);
      throw mapped.message === 'NOT_EDITABLE' ? new Error('NOT_DELETABLE') : mapped;
    }
  },

  /** 예약이 걸리지 않은 OPEN 슬롯만 마감 */
  async closeAllOpenOnDate(dateKey: string): Promise<number> {
    const slots = await this.listByDate(dateKey);
    const targets = slots.filter((s) => s.status === 'OPEN');
    for (const slot of targets) {
      try {
        await scheduleSupabaseService.setScheduleStatus(slot.id, 'CLOSED');
      } catch (e) {
        throw toAppError(e);
      }
    }
    return targets.length;
  },
};
