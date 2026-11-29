export type NotificationRow = {
  notification_id: string;
  user_id: string;
  notification_type: string;
  title: string;
  content: string;
  related_id: string | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
};