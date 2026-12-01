import { mapSellerProductToDateProduct } from '@/features/booking/mappers/productDbMapper';
import { productSupabaseService } from '@/features/booking/services/productSupabaseService';
import { reviewService } from '@/features/review/services/reviewService';
import { supabase } from '@/services/supabase';

import { mapRowToSeller } from '../mappers/sellerProfileMapper';
import { getSellerAges } from './sellerAgeService';
import { Seller } from '../types/seller.types';
import { SellerProfileRow } from '../types/sellerProfileRow.types';

const ACTIVE = 'ACTIVE';

const SELLER_BASE_SELECT = `
  seller_id,
  user_id,
  display_name,
  display_name_changed_at,
  gender,
  region,
  introduction,
  profile_image,
  approval_status,
  created_at,
  updated_at
`;

const SELLER_WITH_BIRTH =
  `${SELLER_BASE_SELECT}, users ( birth_date )`;

function rowList(data: unknown): SellerProfileRow[] {
  if (!Array.isArray(data)) {
    return [];
  }
  return data as SellerProfileRow[];
}

async function fetchWithBirthFallback(
  build: (select: string) => PromiseLike<{ data: unknown; error: { message: string } | null }>
): Promise<SellerProfileRow[]> {
  let { data, error } = await build(SELLER_WITH_BIRTH);

  if (error) {
    console.warn(
      '[sellerService] users 조인 실패, birth_date 없이 재시도',
      error.message
    );
    const fallback = await build(SELLER_BASE_SELECT);
    data = fallback.data;
    error = fallback.error;
  }

  if (error) {
    console.warn('[sellerService]', error.message);
    return [];
  }

  const list = rowList(data);
  // 구매자는 users를 못 읽어서 birth_date가 비어 있음 → 나이만 따로 받아옴
  const missing = list.filter((r) => !r.users?.birth_date).map((r) => r.seller_id);
  if (missing.length > 0) {
    const ages = await getSellerAges(missing);
    for (const row of list) {
      if (ages.has(row.seller_id)) {
        row.public_age = ages.get(row.seller_id);
      }
    }
  }
  return list;
}

export const sellerService = {
  async getSellers(): Promise<Seller[]> {
    const rows = await fetchWithBirthFallback(async (select) =>
      supabase
        .from('seller_profiles')
        .select(select)
        .eq('approval_status', ACTIVE)
        .order('created_at', { ascending: false })
    );
    const sellerIds = rows.map((r) => r.seller_id);
    const productMap = await productSupabaseService.listActiveBySellerIds(
      sellerIds
    );

    const sellers = await Promise.all(
      rows.map(async (row) => {
        const dbProducts = productMap.get(row.seller_id) ?? [];
        const dateProducts = dbProducts.map(mapSellerProductToDateProduct);
        const seller = mapRowToSeller(row, dateProducts);
        const reviews = await reviewService.listVisibleSellerReviews(
          row.seller_id
        );
        if (reviews.length === 0) {
          return seller;
        }
        const rating =
          reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
        return {
          ...seller,
          rating,
          reviewCount: reviews.length,
        };
      })
    );

    return sellers;
  },

  async getSellerById(id: string): Promise<Seller | undefined> {
    const rows = await fetchWithBirthFallback(async (select) =>
      supabase
        .from('seller_profiles')
        .select(select)
        .eq('seller_id', id)
        .eq('approval_status', ACTIVE)
    );
    const row = rows[0];
    if (!row) {
      return undefined;
    }
    const dateProducts = await productSupabaseService.listDateProductsBySellerId(
      id
    );
    const seller = mapRowToSeller(row, dateProducts);
    const reviews = await reviewService.listVisibleSellerReviews(id);
    if (reviews.length === 0) {
      return seller;
    }
    const rating =
      reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
    return {
      ...seller,
      rating,
      reviewCount: reviews.length,
    };
  },

  async getSellerProfileRow(
    sellerId: string
  ): Promise<SellerProfileRow | null> {
    const rows = await fetchWithBirthFallback(async (select) =>
      supabase
        .from('seller_profiles')
        .select(select)
        .eq('seller_id', sellerId)
        .eq('approval_status', ACTIVE)
    );
    return rows[0] ?? null;
  },
};