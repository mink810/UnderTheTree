import { scheduleSupabaseService } from './scheduleSupabaseService';
import { AvailableSlot } from '../types/availability.types';
import { getMockSlotsForSeller } from '../data/availableSlot.mock';

import { isUuid } from '@/features/seller/services/sellerAuthService';

export const availabilityService = {
  async getSlotsBySellerId(sellerId: string): Promise<AvailableSlot[]> {
    if (isUuid(sellerId)) {
      return scheduleSupabaseService.listOpenSlotsForBuyer(sellerId);
    }

    return getMockSlotsForSeller(sellerId);
  },

  async getSlotsBySellerAndDate(
    sellerId: string,
    date: string
  ): Promise<AvailableSlot[]> {
    const slots = await this.getSlotsBySellerId(sellerId);
    return slots.filter((slot) => slot.date === date);
  },
};