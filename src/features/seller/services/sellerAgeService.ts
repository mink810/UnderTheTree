import { supabase } from '@/services/supabase';

/**
 * 판매자 만 나이 (seller_id → age).
 * users는 본인 행만 조회되므로 get_seller_ages() 함수로 나이만 받아옴.
 * 함수가 없거나 실패하면 빈 Map — 화면은 나이 없이 표시.
 */
export async function getSellerAges(
  sellerIds: string[]
): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  const ids = [...new Set(sellerIds)].filter(Boolean);
  if (ids.length === 0) {
    return map;
  }
  const { data, error } = await supabase.rpc('get_seller_ages', {
    p_seller_ids: ids,
  });
  if (error) {
    console.warn('[sellerAgeService]', error.message);
    return map;
  }
  for (const row of (data ?? []) as { seller_id: string; age: number }[]) {
    map.set(row.seller_id, row.age);
  }
  return map;
}
