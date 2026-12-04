import { isUuid } from '@/features/seller/services/sellerAuthService';
import { supabase } from '@/services/supabase';

import { MOCK_NOTIFICATIONS } from '../data/notification.mock';
import { AppNotification } from '../types/notification.types';

import { notificationSupabaseService } from './notificationSupabaseService';

let mockStore = [...MOCK_NOTIFICATIONS];

async function shouldUseDb(): Promise<boolean> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return Boolean(user);
}

export const notificationService = {
  async getNotifications(): Promise<AppNotification[]> {
    if (await shouldUseDb()) {
      const fromDb = await notificationSupabaseService.listForCurrentUser();
      if (fromDb.length > 0) {
        return fromDb;
      }
      return fromDb;
    }

    return [...mockStore].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  },

  async getNotificationById(
    id: string
  ): Promise<AppNotification | undefined> {
    if (isUuid(id) && (await shouldUseDb())) {
      const row = await notificationSupabaseService.getById(id);
      if (row) {
        return row;
      }
    }

    return mockStore.find((item) => item.id === id);
  },

  async getUnreadCount(): Promise<number> {
    if (await shouldUseDb()) {
      const items = await notificationSupabaseService.listForCurrentUser();
      return items.filter((item) => !item.isRead).length;
    }

    return mockStore.filter((item) => !item.isRead).length;
  },

  async markAsRead(id: string): Promise<void> {
    if (isUuid(id) && (await shouldUseDb())) {
      await notificationSupabaseService.markAsRead(id);
      return;
    }

    mockStore = mockStore.map((item) =>
      item.id === id ? { ...item, isRead: true } : item
    );
  },

  async markAllAsRead(): Promise<void> {
    if (await shouldUseDb()) {
      await notificationSupabaseService.markAllAsRead();
      return;
    }

    mockStore = mockStore.map((item) => ({ ...item, isRead: true }));
  },
};