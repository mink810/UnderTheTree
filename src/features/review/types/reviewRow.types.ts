export type ReviewRow = {
  review_id: string;
  reservation_id: string;
  buyer_id: string;
  seller_id: string;
  rating: number;
  tags?: string[] | null;
  content: string | null;
  review_status: 'VISIBLE' | 'HIDDEN' | 'REPORTED';
  created_at: string;
  updated_at: string;
  users?: { nickname: string } | { nickname: string }[] | null;
};