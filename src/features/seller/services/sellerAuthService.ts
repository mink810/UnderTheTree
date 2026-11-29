import { supabase } from '@/services/supabase';

/** 로그인한 사용자의 seller_profiles.seller_id */
export async function getMySellerProfileId(): Promise<string | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const { data, error } = await supabase
    .from('seller_profiles')
    .select('seller_id')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error || !data?.seller_id) {
    return null;
  }

  return data.seller_id;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}