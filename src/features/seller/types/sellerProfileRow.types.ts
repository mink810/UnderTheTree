/** Supabase `public.seller_profiles` (+ optional `users` 조인) */
export type SellerProfileRow = {
  seller_id: string;
  user_id: string;
  display_name: string;
  display_name_changed_at: string | null;
  gender: 'MALE' | 'FEMALE' | 'OTHER';
  region: string;
  introduction: string | null;
  profile_image: string | null;
  approval_status: 'ACTIVE' | 'SUSPENDED' | 'INACTIVE';
  created_at: string;
  updated_at: string;
  users?: { birth_date: string | null } | null;
  /** get_seller_ages()로 받은 만 나이 (users 조인이 막힌 경우) */
  public_age?: number | null;
};