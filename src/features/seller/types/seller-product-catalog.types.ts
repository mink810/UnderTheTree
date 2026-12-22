/**
 * 표시용 상품 종류. DB에 남아 있는 과거 전화데이트(PHONE) 상품/예약도
 * 깨지지 않고 보여야 하므로 PHONE을 유지한다.
 */
export type SellerProductKind = 'PHONE' | 'COFFEE' | 'MEAL';

/** 신규 등록 가능한 상품 종류. 전화데이트는 정책상 신규 등록 제외. */
export type SellerRegistrableProductKind = Exclude<SellerProductKind, 'PHONE'>;

export interface SellerCatalogProduct {
  id: string;
  sellerId: string;
  kind: SellerProductKind;
  name: string;
  description: string;
  price: number;
  durationMinutes: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type SellerProductRegistrationDraft = {
  kind: SellerProductKind | null;
  name: string;
  description: string;
  price: string;
  durationMinutes: string;
  isActive: boolean;
};

export type SellerProductRegistrationErrors = Partial<
  Record<
    | 'kind'
    | 'name'
    | 'description'
    | 'price'
    | 'durationMinutes'
    | 'duplicate'
    | 'global',
    string
  >
>;
