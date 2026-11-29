import { sellerProductCatalogService } from '@/features/seller/services/sellerProductCatalogService';
import { mapCatalogProductToBooking } from '@/features/seller/utils/catalogToBookingProduct';

import { SellerProduct } from '../types/seller-product.types';

import { productSupabaseService } from './productSupabaseService';

export const sellerProductService = {
  async getActiveProductsBySellerId(
    sellerId: string
  ): Promise<SellerProduct[]> {
    const fromDb = await productSupabaseService.listActiveBySellerId(sellerId);
    if (fromDb.length > 0) {
      return fromDb;
    }

    const catalog = await sellerProductCatalogService.listActiveForBuyer(
      sellerId
    );
    if (catalog.length > 0) {
      return catalog.map(mapCatalogProductToBooking);
    }

    return [];
  },

  async getProductById(
    productId: string
  ): Promise<SellerProduct | undefined> {
    const fromDb = await productSupabaseService.getProductById(productId);
    if (fromDb) {
      return fromDb;
    }

    const fromCatalog = await sellerProductCatalogService.getById(productId);
    if (fromCatalog?.isActive) {
      return mapCatalogProductToBooking(fromCatalog);
    }

    return undefined;
  },
};