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
};