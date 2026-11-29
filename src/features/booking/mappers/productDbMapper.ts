import { DateProduct } from '@/features/seller/types/seller.types';

import {
  ProductCategoryEmbed,
  ProductRow,
} from '../types/productRow.types';
import { SellerProduct, SellerProductType } from '../types/seller-product.types';

const CATEGORY_IMAGE: Record<string, string> = {
  PHONE:
    'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=900',
  COFFEE:
    'https://images.unsplash.com/photo-1511920170033-f8396924c10b?w=900',
  MEAL:
    'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?w=900',
};

const DEFAULT_IMAGE =
  'https://images.unsplash.com/photo-1556745753-b290d532158f?w=900';

function resolveCategory(row: ProductRow): ProductCategoryEmbed | null {
  const c = row.product_categories;
  if (!c) {
    return null;
  }
  return Array.isArray(c) ? c[0] ?? null : c;
}

function categoryCodeToDateType(code: string): DateProduct['type'] {
  switch (code.toUpperCase()) {
    case 'PHONE':
      return 'phone';
    case 'COFFEE':
      return 'coffee';
    case 'MEAL':
      return 'meal';
    default:
      return 'coffee';
  }
}

export function mapProductRowToSellerProduct(row: ProductRow): SellerProduct {
  const category = resolveCategory(row);
  const code = (category?.category_code ?? 'COFFEE').toUpperCase() as SellerProductType;

  return {
    id: row.product_id,
    sellerId: row.seller_id,
    type: code,
    name: row.product_name,
    description: row.description?.trim() || category?.category_name || '',
    imageUrl: CATEGORY_IMAGE[code] ?? DEFAULT_IMAGE,
    durationMinutes: row.duration_minutes,
    price: row.price,
    isActive: row.product_status === 'ACTIVE',
  };
}

export function mapSellerProductToDateProduct(
  product: SellerProduct
): DateProduct {
  return {
    type: categoryCodeToDateType(product.type),
    name: product.name,
    price: product.price,
  };
}