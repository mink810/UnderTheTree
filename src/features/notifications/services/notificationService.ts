import { isUuid } from '@/features/seller/services/sellerAuthService';
import { supabase } from '@/services/supabase';

import { AppNotification } from '../types/notification.types';

import { notificationSupabaseService } from './notificationSupabaseService';

async function isLoggedIn(): Promise<boolean> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return Boolean(user);
}

export const notificationService = {
  /** 비로그인이면 빈 배열 */
  async getNotifications(): Promise<AppNotification[]> {
    if (!(await isLoggedIn())) {
      return [];
    }
    return notificationSupabaseService.listForCurrentUser();
  },

  /** 비로그인·없는 알림이면 undefined */
  async getNotificationById(
    id: string
  ): Promise<AppNotification | undefined> {
    if (!isUuid(id) || !(await isLoggedIn())) {
      return undefined;
    }
    const row = await notificationSupabaseService.getById(id);
    return row ?? undefined;
  },

  /** 비로그인이면 0 */
  async getUnreadCount(): Promise<number> {
    if (!(await isLoggedIn())) {
      return 0;
    }
    const items = await notificationSupabaseService.listForCurrentUser();
    return items.filter((item) => !item.isRead).length;
  },

  /** 비로그인이면 NOT_AUTHENTICATED, 잘못된 id면 NOTIFICATION_NOT_FOUND 오류 */
  async markAsRead(id: string): Promise<void> {
    if (!(await isLoggedIn())) {
      throw new Error('NOT_AUTHENTICATED');
    }
    if (!isUuid(id)) {
      throw new Error('NOTIFICATION_NOT_FOUND');
    }
    await notificationSupabaseService.markAsRead(id);
  },

  /** 비로그인이면 NOT_AUTHENTICATED 오류 */
  async markAllAsRead(): Promise<void> {
    if (!(await isLoggedIn())) {
      throw new Error('NOT_AUTHENTICATED');
    }
    await notificationSupabaseService.markAllAsRead();
  },
};
