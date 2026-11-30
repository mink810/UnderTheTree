import { mapSellerProductToDateProduct } from '@/features/booking/mappers/productDbMapper';
import { productSupabaseService } from '@/features/booking/services/productSupabaseService';
import { reviewService } from '@/features/review/services/reviewService';
import { supabase } from '@/services/supabase';

import {
  mapRowToSeller,
  mapRowToSellerProfile,
} from '../mappers/sellerProfileMapper';
import { SellerProfile } from '../types/seller-profile.types';

import { sellerService } from './sellerService';

type ProfileExtras = {
  height_cm: number | null;
  mbti: string | null;
  favorite_things: string | null;
  sns_links: { instagram?: string; youtube?: string } | null;
};

/** 프로필 수정에서 추가한 칼럼 · 사진. SQL 적용 전이면 빈 값으로 동작 */
async function loadExtras(sellerId: string): Promise<{
  extras: ProfileExtras | null;
  photos: string[];
}> {
  const [extrasRes, imagesRes] = await Promise.all([
    supabase
      .from('seller_profiles')
      .select('height_cm, mbti, favorite_things, sns_links')
      .eq('seller_id', sellerId)
      .maybeSingle(),
    supabase
      .from('seller_images')
      .select('image_url, is_main, display_order')
      .eq('seller_id', sellerId)
      .order('display_order', { ascending: true }),
  ]);

  if (extrasRes.error) {
    console.warn('[sellerProfileService] extras', extrasRes.error.message);
  }
  if (imagesRes.error) {
    console.warn('[sellerProfileService] images', imagesRes.error.message);
  }

  const images = (imagesRes.data ?? []) as {
    image_url: string;
    is_main: boolean;
  }[];
  // 메인 사진을 맨 앞으로
  const photos = [
    ...images.filter((i) => i.is_main),
    ...images.filter((i) => !i.is_main),
  ].map((i) => i.image_url);

  return {
    extras: (extrasRes.data as ProfileExtras | null) ?? null,
    photos,
  };
}

export const sellerProfileService = {
  async getProfile(sellerId: string): Promise<SellerProfile | null> {
    const row = await sellerService.getSellerProfileRow(sellerId);
    if (!row) {
      return null;
    }

    const dateProducts =
      await productSupabaseService.listDateProductsBySellerId(sellerId);
    const seller = mapRowToSeller(row, dateProducts);
    const base = mapRowToSellerProfile(row, seller);
    const { extras, photos } = await loadExtras(sellerId);
    const profile: SellerProfile = {
      ...base,
      photos: photos.length > 0 ? photos : base.photos,
      height: extras?.height_cm ?? undefined,
      favoriteThings: extras?.favorite_things ?? undefined,
      hashtags: extras?.mbti ? [extras.mbti] : base.hashtags,
      snsLinks: extras?.sns_links ?? base.snsLinks,
    };

    const fullProducts = await productSupabaseService.listActiveBySellerId(
      sellerId
    );
    const sellerReviews = await reviewService.listVisibleSellerReviews(
      sellerId
    );
    const reviewCount = sellerReviews.length;
    const rating =
      reviewCount > 0
        ? sellerReviews.reduce((sum, r) => sum + r.rating, 0) / reviewCount
        : profile.rating;

  if (fullProducts.length > 0) {
      return {
        ...profile,
        products: fullProducts.map(mapSellerProductToDateProduct),
        reviews: sellerReviews,
        rating,
        reviewCount,
      };
    }

    return {
      ...profile,
      reviews: sellerReviews,
      rating,
      reviewCount,
    };
  },
};