import { mapSellerProductToDateProduct } from '@/features/booking/mappers/productDbMapper';
import { productSupabaseService } from '@/features/booking/services/productSupabaseService';
import { reviewService } from '@/features/review/services/reviewService';

import {
  mapRowToSeller,
  mapRowToSellerProfile,
} from '../mappers/sellerProfileMapper';
import { SellerProfile } from '../types/seller-profile.types';

import { sellerService } from './sellerService';

export const sellerProfileService = {
  async getProfile(sellerId: string): Promise<SellerProfile | null> {
    const row = await sellerService.getSellerProfileRow(sellerId);
    if (!row) {
      return null;
    }

    const dateProducts =
      await productSupabaseService.listDateProductsBySellerId(sellerId);
    const seller = mapRowToSeller(row, dateProducts);
    const profile = mapRowToSellerProfile(row, seller);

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