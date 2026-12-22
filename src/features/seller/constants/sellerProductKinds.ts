import {
  SellerProductKind,
  SellerRegistrableProductKind,
} from '../types/seller-product-catalog.types';

export type ProductKindOption<K extends SellerProductKind = SellerProductKind> = {
  kind: K;
  title: string;
  subtitle: string;
  icon: string;
  defaultPrice: number;
  defaultDurationMinutes: number;
  defaultName: string;
};

/** 상품 등록 화면에서 고를 수 있는 종류 (신규 등록용) */
export const SELLER_PRODUCT_KIND_OPTIONS: ProductKindOption<SellerRegistrableProductKind>[] = [
  {
    kind: 'COFFEE',
    title: '커피데이트',
    subtitle: '카페에서 만나요',
    icon: '☕',
    defaultPrice: 50_000,
    defaultDurationMinutes: 60,
    defaultName: '커피데이트',
  },
  {
    kind: 'MEAL',
    title: '식사데이트',
    subtitle: '함께 식사해요',
    icon: '🍽️',
    defaultPrice: 100_000,
    defaultDurationMinutes: 90,
    defaultName: '식사데이트',
  },
];

/**
 * 신규 등록은 막혔지만 과거 데이터 표시를 위해 남겨 둔 종류.
 * 등록 선택지(SELLER_PRODUCT_KIND_OPTIONS)에는 절대 넣지 않는다.
 */
const LEGACY_PRODUCT_KIND_OPTIONS: ProductKindOption[] = [
  {
    kind: 'PHONE',
    title: '전화데이트',
    subtitle: '신규 등록 종료',
    icon: '📞',
    defaultPrice: 10_000,
    defaultDurationMinutes: 30,
    defaultName: '전화데이트',
  },
];

/** 표시용 조회: 과거 전화데이트 상품도 라벨/아이콘을 돌려준다. */
export function getProductKindOption(
  kind: SellerProductKind
): ProductKindOption | undefined {
  return (
    SELLER_PRODUCT_KIND_OPTIONS.find((o) => o.kind === kind) ??
    LEGACY_PRODUCT_KIND_OPTIONS.find((o) => o.kind === kind)
  );
}
