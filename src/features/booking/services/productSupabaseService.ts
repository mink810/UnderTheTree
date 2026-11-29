import { supabase } from '@/services/supabase';

import {
  mapProductRowToSellerProduct,
  mapSellerProductToDateProduct,
} from '../mappers/productDbMapper';
import { ProductRow } from '../types/productRow.types';
import { SellerProduct } from '../types/seller-product.types';
import { DateProduct } from '@/features/seller/types/seller.types';

const ACTIVE = 'ACTIVE';

const PRODUCT_SELECT = `
  product_id,
  seller_id,
  product_name,
  description,
  price,
  duration_minutes,
  product_status,
  product_categories ( category_code, category_name )
`;

function rows(data: unknown): ProductRow[] {
  return Array.isArray(data) ? (data as ProductRow[]) : [];
}

function toSellerProducts(data: unknown): SellerProduct[] {
  return rows(data)
    .filter((row) => row.product_status === ACTIVE)
    .map(mapProductRowToSellerProduct);
}

export const productSupabaseService = {
  async listActiveBySellerId(sellerId: string): Promise<SellerProduct[]> {
    const { data, error } = await supabase
      .from('products')
      .select(PRODUCT_SELECT)
      .eq('seller_id', sellerId)
      .eq('product_status', ACTIVE)
      .order('price', { ascending: true });

    if (error) {
      console.warn('[productSupabaseService.listActiveBySellerId]', error.message);
      return [];
    }

    return toSellerProducts(data);
  },

  async listDateProductsBySellerId(sellerId: string): Promise<DateProduct[]> {
    const products = await this.listActiveBySellerId(sellerId);
    return products.map(mapSellerProductToDateProduct);
  },

  async listActiveBySellerIds(
    sellerIds: string[]
  ): Promise<Map<string, SellerProduct[]>> {
    const map = new Map<string, SellerProduct[]>();
    if (sellerIds.length === 0) {
      return map;
    }

    const { data, error } = await supabase
      .from('products')
      .select(PRODUCT_SELECT)
      .in('seller_id', sellerIds)
      .eq('product_status', ACTIVE)
      .order('price', { ascending: true });

    if (error) {
      console.warn('[productSupabaseService.listActiveBySellerIds]', error.message);
      return map;
    }

    for (const product of toSellerProducts(data)) {
      const list = map.get(product.sellerId) ?? [];
      list.push(product);
      map.set(product.sellerId, list);
    }

    return map;
  },

  async getProductById(productId: string): Promise<SellerProduct | undefined> {
    const { data, error } = await supabase
      .from('products')
      .select(PRODUCT_SELECT)
      .eq('product_id', productId)
      .eq('product_status', ACTIVE)
      .maybeSingle();

    if (error || !data) {
      if (error) {
        console.warn('[productSupabaseService.getProductById]', error.message);
      }
      return undefined;
    }

    return mapProductRowToSellerProduct(data as ProductRow);
  },
};