import {
  AppNotification,
  NotificationTargetType,
  NotificationType,
} from '../types/notification.types';
import { NotificationRow } from '../types/notificationRow.types';

const KNOWN_TYPES: NotificationType[] = [
  'BOOKING',
  'PAYMENT',
  'MESSAGE',
  'REVIEW',
  'SYSTEM',
];

function toNotificationType(value: string): NotificationType {
  const upper = value.toUpperCase() as NotificationType;
  return KNOWN_TYPES.includes(upper) ? upper : 'SYSTEM';
}

function inferTargetType(
  type: NotificationType,
  relatedId?: string | null
): NotificationTargetType {
  if (!relatedId) {
    return 'NONE';
  }

  switch (type) {
    case 'BOOKING':
    case 'PAYMENT':
      return 'BOOKING_DETAIL';
    case 'MESSAGE':
      return 'CHAT_ROOM';
    case 'REVIEW':
      return 'REVIEW_WRITE';
    default:
      return 'NONE';
  }
}

export function mapNotificationRowToApp(row: NotificationRow): AppNotification {
  const type = toNotificationType(row.notification_type);
  const relatedId = row.related_id ?? undefined;
  const targetType = inferTargetType(type, relatedId);

  return {
    id: row.notification_id,
    type,
    title: row.title,
    message: row.content,
    createdAt: row.created_at,
    isRead: row.is_read,
    targetType,
    targetId: relatedId,
    metadata:
      relatedId &&
      (targetType === 'BOOKING_DETAIL' ||
        targetType === 'CHAT_ROOM' ||
        targetType === 'REVIEW_WRITE')
        ? {
            bookingId: relatedId,
            chatRoomId: targetType === 'CHAT_ROOM' ? relatedId : undefined,
          }
        : undefined,
  };
}