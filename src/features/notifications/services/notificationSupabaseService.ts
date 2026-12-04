import { supabase } from '@/services/supabase';

import { mapNotificationRowToApp } from '../mappers/notificationDbMapper';
import { AppNotification } from '../types/notification.types';
import { NotificationRow } from '../types/notificationRow.types';

const SELECT = `
  notification_id,
  user_id,
  notification_type,
  title,
  content,
  related_id,
  is_read,
  read_at,
  created_at
`;

async function requireUserId(): Promise<string | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

function rows(data: unknown): NotificationRow[] {
  return Array.isArray(data) ? (data as NotificationRow[]) : [];
}

export const notificationSupabaseService = {
  /** 알림의 예약에서 내가 구매자인지 판매자인지 (판매자 계정도 같은 알림함을 씀) */
  async getReservationRole(
    reservationId: string
  ): Promise<'BUYER' | 'SELLER' | null> {
    const userId = await requireUserId();
    if (!userId) {
      return null;
    }
    const { data, error } = await supabase
      .from('reservations')
      .select('buyer_id')
      .eq('reservation_id', reservationId)
      .maybeSingle();
    if (error || !data) {
      return null;
    }
    return (data as { buyer_id: string }).buyer_id === userId ? 'BUYER' : 'SELLER';
  },

  async listForCurrentUser(): Promise<AppNotification[]> {
    const userId = await requireUserId();
    if (!userId) {
      return [];
    }

    const { data, error } = await supabase
      .from('notifications')
      .select(SELECT)
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('[notificationSupabaseService.list]', error.message);
      return [];
    }

    return rows(data).map(mapNotificationRowToApp);
  },

  async getById(notificationId: string): Promise<AppNotification | null> {
    const userId = await requireUserId();
    if (!userId) {
      return null;
    }

    const { data, error } = await supabase
      .from('notifications')
      .select(SELECT)
      .eq('notification_id', notificationId)
      .eq('user_id', userId)
      .maybeSingle();

    if (error || !data) {
      return null;
    }

    return mapNotificationRowToApp(data as NotificationRow);
  },

  async markAsRead(notificationId: string): Promise<boolean> {
    const userId = await requireUserId();
    if (!userId) {
      return false;
    }

    const { error } = await supabase
      .from('notifications')
      .update({
        is_read: true,
        read_at: new Date().toISOString(),
      })
      .eq('notification_id', notificationId)
      .eq('user_id', userId);

    return !error;
  },

  async markAllAsRead(): Promise<boolean> {
    const userId = await requireUserId();
    if (!userId) {
      return false;
    }

    const { error } = await supabase
      .from('notifications')
      .update({
        is_read: true,
        read_at: new Date().toISOString(),
      })
      .eq('user_id', userId)
      .eq('is_read', false);

    return !error;
  },
};