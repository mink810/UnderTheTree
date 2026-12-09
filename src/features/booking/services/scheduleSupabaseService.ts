import { supabase } from '@/services/supabase';

import {
  localDateTimeToIso,
  mapScheduleRowToAvailableSlot,
  mapScheduleRowToSellerSlot,
} from '../mappers/scheduleDbMapper';
import { AvailableSlot } from '../types/availability.types';
import { ScheduleRow } from '../types/scheduleRow.types';
import { addDays, formatDateKey, parseDateKey } from '../utils/time';

import { SellerScheduleSlot } from '@/features/seller/types/seller-schedule.types';

const OPEN = 'OPEN';

const SCHEDULE_SELECT = `
  schedule_id,
  seller_id,
  start_at,
  end_at,
  schedule_status,
  created_at,
  updated_at
`;

function rows(data: unknown): ScheduleRow[] {
  return Array.isArray(data) ? (data as ScheduleRow[]) : [];
}

export const scheduleSupabaseService = {
  async listOpenSlotsForBuyer(sellerId: string): Promise<AvailableSlot[]> {
    // 서버(prepare_payment)는 시작 시각이 지난 슬롯을 SCHEDULE_PAST로 거절하므로
    // 아직 시작하지 않은 슬롯만 보여 준다.
    const now = new Date().toISOString();

    const { data, error } = await supabase
      .from('seller_schedules')
      .select(SCHEDULE_SELECT)
      .eq('seller_id', sellerId)
      .eq('schedule_status', OPEN)
      .gt('start_at', now)
      .order('start_at', { ascending: true });

    if (error) {
      console.warn('[scheduleSupabaseService.listOpenSlotsForBuyer]', error.message);
      return [];
    }

    return rows(data).map(mapScheduleRowToAvailableSlot);
  },

  async listSchedulesForSeller(sellerId: string): Promise<SellerScheduleSlot[]> {
    const { data, error } = await supabase
      .from('seller_schedules')
      .select(SCHEDULE_SELECT)
      .eq('seller_id', sellerId)
      .order('start_at', { ascending: true });

    if (error) {
      console.warn('[scheduleSupabaseService.listSchedulesForSeller]', error.message);
      return [];
    }

    return rows(data).map(mapScheduleRowToSellerSlot);
  },

  async insertOpenSchedule(input: {
    sellerId: string;
    date: string;
    startTime: string;
    endTime: string;
  }): Promise<SellerScheduleSlot> {
    const start_at = localDateTimeToIso(input.date, input.startTime);
    const end_at = localDateTimeToIso(input.date, input.endTime);

    const { data, error } = await supabase
      .from('seller_schedules')
      .insert({
        seller_id: input.sellerId,
        start_at,
        end_at,
        schedule_status: OPEN,
      })
      .select(SCHEDULE_SELECT)
      .single();

    if (error) {
      if (error.code === '23P01' || error.message.includes('overlap')) {
        throw new Error('DUPLICATE_SLOT');
      }
      throw error;
    }

    return mapScheduleRowToSellerSlot(data as ScheduleRow);
  },

  async updateOpenSchedule(
    scheduleId: string,
    patch: { date: string; startTime: string; endTime: string }
  ): Promise<void> {
    const start_at = localDateTimeToIso(patch.date, patch.startTime);
    const end_at = localDateTimeToIso(patch.date, patch.endTime);

    const { error } = await supabase
      .from('seller_schedules')
      .update({
        start_at,
        end_at,
        updated_at: new Date().toISOString(),
      })
      .eq('schedule_id', scheduleId)
      .eq('schedule_status', OPEN);

    if (error) {
      if (error.code === '23P01' || error.message.includes('overlap')) {
        throw new Error('DUPLICATE_SLOT');
      }
      throw error;
    }
  },

  async setScheduleStatus(
    scheduleId: string,
    scheduleStatus: 'OPEN' | 'CLOSED'
  ): Promise<void> {
    const { error } = await supabase
      .from('seller_schedules')
      .update({
        schedule_status: scheduleStatus,
        updated_at: new Date().toISOString(),
      })
      .eq('schedule_id', scheduleId);

    if (error) {
      throw error;
    }
  },

  async deleteSchedule(scheduleId: string): Promise<void> {
    const { error } = await supabase
      .from('seller_schedules')
      .delete()
      .eq('schedule_id', scheduleId);

    if (error) {
      throw error;
    }
  },

  async closeAllOpenOnDate(
    sellerId: string,
    dateKey: string
  ): Promise<number> {
    const dayStart = localDateTimeToIso(dateKey, '00:00');
    const nextDay = formatDateKey(addDays(parseDateKey(dateKey), 1));
    const dayEnd = localDateTimeToIso(nextDay, '00:00');

    const { data, error } = await supabase
      .from('seller_schedules')
      .select('schedule_id')
      .eq('seller_id', sellerId)
      .eq('schedule_status', OPEN)
      .gte('start_at', dayStart)
      .lt('start_at', dayEnd);

    if (error || !data?.length) {
      return 0;
    }

    const ids = data.map((row) => row.schedule_id as string);
    const { error: updateError } = await supabase
      .from('seller_schedules')
      .update({
        schedule_status: 'CLOSED',
        updated_at: new Date().toISOString(),
      })
      .in('schedule_id', ids);

    if (updateError) {
      throw updateError;
    }

    return ids.length;
  },
};