export type ScheduleRow = {
  schedule_id: string;
  seller_id: string;
  start_at: string;
  end_at: string;
  schedule_status: 'OPEN' | 'CLOSED';
  created_at: string;
  updated_at: string;
};