import { scheduleSupabaseService } from '@/features/booking/services/scheduleSupabaseService';
import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  getMySellerProfileId,
  isUuid,
} from './sellerAuthService';
import { SELLER_CATALOG_OWNER_ID } from './sellerProductCatalogService';
import { SellerScheduleSlot, SellerSlotStatus } from '../types/seller-schedule.types';
import { rangesOverlap } from '../utils/sellerScheduleTime';

const STORAGE_KEY = '@my-date-app/seller/schedule-slots';

function nowIso() {
  return new Date().toISOString();
}

async function readAll(): Promise<SellerScheduleSlot[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    return JSON.parse(raw) as SellerScheduleSlot[];
  } catch {
    return [];
  }
}

async function writeAll(slots: SellerScheduleSlot[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(slots));
}

async function resolveSellerId(explicit?: string): Promise<string> {
  if (explicit && isUuid(explicit)) {
    return explicit;
  }
  const mine = await getMySellerProfileId();
  if (mine) {
    return mine;
  }
  return explicit ?? SELLER_CATALOG_OWNER_ID;
}

async function useSupabaseFor(sellerId: string): Promise<boolean> {
  return isUuid(sellerId) && (await getMySellerProfileId()) === sellerId;
}

export const sellerScheduleService = {
  sellerId: SELLER_CATALOG_OWNER_ID,

  async listSlots(sellerId?: string): Promise<SellerScheduleSlot[]> {
    const id = await resolveSellerId(sellerId);

    if (isUuid(id) && (await getMySellerProfileId()) === id) {
      return scheduleSupabaseService.listSchedulesForSeller(id);
    }

    const all = await readAll();
    return all.filter((s) => s.sellerId === id);
  },

  async listByDate(
    dateKey: string,
    sellerId?: string
  ): Promise<SellerScheduleSlot[]> {
    const list = await this.listSlots(sellerId);
    return list
      .filter((s) => s.date === dateKey)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  },

  async openSlot(input: {
    date: string;
    startTime: string;
    endTime: string;
    productId: string;
  }): Promise<SellerScheduleSlot> {
    const sellerId = await resolveSellerId();

    if (await useSupabaseFor(sellerId)) {
      const slot = await scheduleSupabaseService.insertOpenSchedule({
        sellerId,
        date: input.date,
        startTime: input.startTime,
        endTime: input.endTime,
      });
      return { ...slot, productId: input.productId };
    }

    const all = await readAll();
    const sameDay = all.filter(
      (s) => s.sellerId === sellerId && s.date === input.date
    );
    const overlap = sameDay.some((s) =>
      rangesOverlap(s.startTime, s.endTime, input.startTime, input.endTime)
    );
    if (overlap) {
      throw new Error('DUPLICATE_SLOT');
    }

    const timestamp = nowIso();
    const slot: SellerScheduleSlot = {
      id: `slot-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      sellerId,
      date: input.date,
      startTime: input.startTime,
      endTime: input.endTime,
      productId: input.productId,
      status: 'OPEN',
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    await writeAll([...all, slot]);
    return slot;
  },

  async updateOpenSlot(
    slotId: string,
    patch: { startTime: string; endTime: string; productId: string }
  ): Promise<void> {
    const sellerId = await resolveSellerId();

    if (isUuid(slotId) && (await useSupabaseFor(sellerId))) {
      const slots = await scheduleSupabaseService.listSchedulesForSeller(
        sellerId
      );
      const existing = slots.find((s) => s.id === slotId);
      if (!existing) {
        throw new Error('NOT_FOUND');
      }
      if (existing.status !== 'OPEN') {
        throw new Error('NOT_EDITABLE');
      }
      await scheduleSupabaseService.updateOpenSchedule(slotId, {
        date: existing.date,
        startTime: patch.startTime,
        endTime: patch.endTime,
      });
      return;
    }

    const all = await readAll();
    const index = all.findIndex((s) => s.id === slotId);
    if (index < 0) {
      throw new Error('NOT_FOUND');
    }
    const slot = all[index];
    if (slot.status !== 'OPEN') {
      throw new Error('NOT_EDITABLE');
    }
    const sameDay = all.filter(
      (s) =>
        s.sellerId === slot.sellerId &&
        s.date === slot.date &&
        s.id !== slotId
    );
    if (
      sameDay.some((s) =>
        rangesOverlap(s.startTime, s.endTime, patch.startTime, patch.endTime)
      )
    ) {
      throw new Error('DUPLICATE_SLOT');
    }
    const next = [...all];
    next[index] = {
      ...slot,
      ...patch,
      updatedAt: nowIso(),
    };
    await writeAll(next);
  },

  async setSlotStatus(slotId: string, status: SellerSlotStatus): Promise<void> {
    const sellerId = await resolveSellerId();

    if (isUuid(slotId) && (await useSupabaseFor(sellerId))) {
      if (status === 'OPEN') {
        await scheduleSupabaseService.setScheduleStatus(slotId, 'OPEN');
      } else if (status === 'CLOSED') {
        await scheduleSupabaseService.setScheduleStatus(slotId, 'CLOSED');
      } else {
        throw new Error('NOT_EDITABLE');
      }
      return;
    }

    const all = await readAll();
    const index = all.findIndex((s) => s.id === slotId);
    if (index < 0) {
      throw new Error('NOT_FOUND');
    }
    const slot = all[index];
    if (
      status === 'OPEN' &&
      (slot.status === 'RESERVED' || slot.status === 'COMPLETED')
    ) {
      throw new Error('NOT_EDITABLE');
    }
    const next = [...all];
    next[index] = { ...slot, status, updatedAt: nowIso() };
    await writeAll(next);
  },

  async deleteSlot(slotId: string): Promise<void> {
    const sellerId = await resolveSellerId();

    if (isUuid(slotId) && (await useSupabaseFor(sellerId))) {
      await scheduleSupabaseService.deleteSchedule(slotId);
      return;
    }

    const all = await readAll();
    const slot = all.find((s) => s.id === slotId);
    if (!slot) {
      throw new Error('NOT_FOUND');
    }
    if (slot.status === 'RESERVED') {
      throw new Error('NOT_DELETABLE');
    }
    await writeAll(all.filter((s) => s.id !== slotId));
  },

  async closeAllOpenOnDate(dateKey: string): Promise<number> {
    const sellerId = await resolveSellerId();

    if (await useSupabaseFor(sellerId)) {
      return scheduleSupabaseService.closeAllOpenOnDate(sellerId, dateKey);
    }

    const all = await readAll();
    let count = 0;
    const next = all.map((s) => {
      if (s.sellerId === sellerId && s.date === dateKey && s.status === 'OPEN') {
        count += 1;
        return { ...s, status: 'CLOSED' as const, updatedAt: nowIso() };
      }
      return s;
    });
    await writeAll(next);
    return count;
  },
};