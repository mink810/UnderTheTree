import { SellerProduct } from '../types/seller-product.types';

import { productSupabaseService } from './productSupabaseService';

/** 구매자 화면용 상품 조회 — 공개 판매자의 판매 중(ACTIVE) 상품만 */
export const sellerProductService = {
  async getActiveProductsBySellerId(
    sellerId: string
  ): Promise<SellerProduct[]> {
    return productSupabaseService.listActiveBySellerId(sellerId);
  },

  async getProductById(
    productId: string
  ): Promise<SellerProduct | undefined> {
    return productSupabaseService.getProductById(productId);
  },
};
