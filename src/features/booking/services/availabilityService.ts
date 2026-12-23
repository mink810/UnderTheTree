import { scheduleSupabaseService } from './scheduleSupabaseService';
import { AvailableSlot } from '../types/availability.types';

import { isUuid } from '@/features/seller/services/sellerAuthService';

export const availabilityService = {
  /** 잘못된 판매자 id면 빈 배열 */
  async getSlotsBySellerId(sellerId: string): Promise<AvailableSlot[]> {
    if (!isUuid(sellerId)) {
      return [];
    }
    return scheduleSupabaseService.listOpenSlotsForBuyer(sellerId);
  },

  async getSlotsBySellerAndDate(
    sellerId: string,
    date: string
  ): Promise<AvailableSlot[]> {
    const slots = await this.getSlotsBySellerId(sellerId);
    return slots.filter((slot) => slot.date === date);
  },
};
