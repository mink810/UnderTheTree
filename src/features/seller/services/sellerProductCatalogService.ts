import { supabase } from '@/services/supabase';

import {
  SellerCatalogProduct,
  SellerProductKind,
  SellerProductRegistrationDraft,
  SellerRegistrableProductKind,
} from '../types/seller-product-catalog.types';

import { getMySellerProfileId, isUuid } from './sellerAuthService';

/**
 * 판매자 화면에서 "내 상품"을 가리킬 때 쓰는 값.
 * 실제 seller_id(UUID)가 아니면 로그인한 판매자의 seller_id로 바꿔서 조회함.
 */
export const SELLER_CATALOG_OWNER_ID = 'me';

const SQL_FILE = 'docs/supabase-seller-products.sql';

const PRODUCT_SELECT = `
  product_id,
  seller_id,
  product_name,
  description,
  price,
  duration_minutes,
  product_status,
  created_at,
  updated_at,
  product_categories ( category_code )
`;

type CatalogRow = {
  product_id: string;
  seller_id: string;
  product_name: string;
  description: string | null;
  price: number;
  duration_minutes: number;
  product_status: string;
  created_at: string;
  updated_at: string;
  category_code?: string;
  product_categories?: { category_code: string } | { category_code: string }[] | null;
};

/** 신규 등록 가능한 종류. 전화데이트(PHONE)는 정책상 제외. */
const KINDS: SellerRegistrableProductKind[] = ['COFFEE', 'MEAL'];

/**
 * DB 조회 결과 해석용. 과거 PHONE 상품이 COFFEE로 잘못 보이지 않도록
 * 표시용으로는 PHONE을 계속 인식한다.
 */
const DISPLAY_KINDS: SellerProductKind[] = ['PHONE', ...KINDS];

function toKind(row: CatalogRow): SellerProductKind {
  const embed = Array.isArray(row.product_categories)
    ? row.product_categories[0]
    : row.product_categories;
  const code = (row.category_code ?? embed?.category_code ?? '').toUpperCase();
  return (DISPLAY_KINDS as string[]).includes(code)
    ? (code as SellerProductKind)
    : 'COFFEE';
}

function mapRow(row: CatalogRow): SellerCatalogProduct {
  return {
    id: row.product_id,
    sellerId: row.seller_id,
    kind: toKind(row),
    name: row.product_name,
    description: row.description ?? '',
    price: row.price,
    durationMinutes: row.duration_minutes,
    isActive: row.product_status === 'ACTIVE',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function resolveSellerId(sellerId?: string): Promise<string | null> {
  if (sellerId && isUuid(sellerId)) {
    return sellerId;
  }
  return getMySellerProfileId();
}

function mapSaveError(error: { code?: string; message?: string }): Error {
  const msg = error.message ?? '';
  if (error.code === 'PGRST202' || /Could not find the function/i.test(msg)) {
    return new Error(`서버 설정이 아직 안 되어 있어요. (${SQL_FILE} 실행 필요)`);
  }
  if (msg.includes('DUPLICATE_KIND')) {
    return new Error('DUPLICATE_KIND');
  }
  const known: Record<string, string> = {
    NOT_AUTHENTICATED: '로그인이 필요해요. 다시 로그인해 주세요.',
    SELLER_PROFILE_NOT_FOUND: '판매자 프로필이 없어요. 판매자 신청을 먼저 해 주세요.',
    SELLER_NOT_ACTIVE: '승인된 판매자만 상품을 등록할 수 있어요.',
    NAME_REQUIRED: '상품명을 입력해 주세요.',
    DESCRIPTION_REQUIRED: '상품 설명을 입력해 주세요.',
    PRICE_INVALID: '판매 가격은 0보다 커야 해요.',
    DURATION_INVALID: '이용 시간은 0보다 커야 해요.',
    CATEGORY_INVALID: '상품 종류를 다시 선택해 주세요.',
    PRODUCT_NOT_FOUND: '상품을 찾을 수 없어요.',
  };
  for (const [code, text] of Object.entries(known)) {
    if (msg.includes(code)) {
      return new Error(text);
    }
  }
  return new Error('저장하지 못했어요. 잠시 후 다시 시도해 주세요.');
}

async function save(
  productId: string | null,
  draft: SellerProductRegistrationDraft
): Promise<SellerCatalogProduct> {
  if (!draft.kind) {
    throw new Error('KIND_REQUIRED');
  }
  // 신규 등록은 등록 가능한 종류만 허용 (서버 save_my_product도 비활성 카테고리를 거부함).
  // 기존 상품 수정은 카테고리를 바꾸지 않으므로 과거 PHONE 상품도 통과.
  if (!productId && !(KINDS as string[]).includes(draft.kind)) {
    throw new Error('상품 종류를 다시 선택해 주세요.');
  }
  const { data, error } = await supabase.rpc('save_my_product', {
    p_product_id: productId,
    p_category_code: draft.kind,
    p_product_name: draft.name.trim(),
    p_description: draft.description.trim(),
    p_price: Number(draft.price.replace(/,/g, '')),
    p_duration_minutes: Number(draft.durationMinutes),
    p_is_active: draft.isActive,
  });
  if (error) {
    console.warn('[sellerProductCatalogService] save', error);
    throw mapSaveError(error);
  }
  return mapRow(data as CatalogRow);
}

export const sellerProductCatalogService = {
  /** 판매자 본인 화면용: 숨긴 상품 포함 */
  async listBySeller(sellerId?: string): Promise<SellerCatalogProduct[]> {
    const id = await resolveSellerId(sellerId);
    if (!id) {
      return [];
    }
    const { data, error } = await supabase
      .from('products')
      .select(PRODUCT_SELECT)
      .eq('seller_id', id)
      .order('updated_at', { ascending: false });
    if (error) {
      console.warn('[sellerProductCatalogService] list', error.message);
      return [];
    }
    return ((data ?? []) as CatalogRow[]).map(mapRow);
  },

  async getRegisteredKinds(sellerId?: string): Promise<SellerProductKind[]> {
    const list = await this.listBySeller(sellerId);
    return list.map((p) => p.kind);
  },

  async registerProduct(
    _sellerId: string,
    draft: SellerProductRegistrationDraft
  ): Promise<SellerCatalogProduct> {
    return save(null, draft);
  },

  async listActiveForBuyer(sellerId?: string): Promise<SellerCatalogProduct[]> {
    const list = await this.listBySeller(sellerId);
    return list.filter((p) => p.isActive);
  },

  async getById(productId: string): Promise<SellerCatalogProduct | undefined> {
    if (!isUuid(productId)) {
      return undefined;
    }
    const { data, error } = await supabase
      .from('products')
      .select(PRODUCT_SELECT)
      .eq('product_id', productId)
      .maybeSingle();
    if (error || !data) {
      if (error) {
        console.warn('[sellerProductCatalogService] get', error.message);
      }
      return undefined;
    }
    return mapRow(data as CatalogRow);
  },

  async updateProduct(
    productId: string,
    draft: SellerProductRegistrationDraft
  ): Promise<SellerCatalogProduct> {
    return save(productId, draft);
  },
};
