import { DateProduct } from '../types/seller.types';
import { Seller } from '../types/seller.types';
import { SellerProfile } from '../types/seller-profile.types';
import { SellerProfileRow } from '../types/sellerProfileRow.types';

const DEFAULT_PROFILE_IMAGE =
  'https://images.unsplash.com/photo-1529156069898-49953e39b3ac?w=600';

const NEW_SELLER_DAYS = 14;

function computeAge(birthDate: string | null | undefined): number {
  if (!birthDate) {
    return 0;
  }
  const [y, m, d] = birthDate.split('-').map(Number);
  const born = new Date(y, m - 1, d);
  if (Number.isNaN(born.getTime())) {
    return 0;
  }
  const today = new Date();
  let age = today.getFullYear() - born.getFullYear();
  const monthDiff = today.getMonth() - born.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < born.getDate())) {
    age -= 1;
  }
  return Math.max(age, 0);
}

function isNewSeller(createdAt: string): boolean {
  const created = new Date(createdAt);
  if (Number.isNaN(created.getTime())) {
    return false;
  }
  const diffMs = Date.now() - created.getTime();
  return diffMs <= NEW_SELLER_DAYS * 24 * 60 * 60 * 1000;
}

export function mapRowToSeller(
  row: SellerProfileRow,
  products: DateProduct[] = []
): Seller {
  const birthDate = row.users?.birth_date ?? null;
  const createdDay = row.created_at.slice(0, 10);

  return {
    id: row.seller_id,
    nickname: row.display_name,
    age: row.public_age ?? computeAge(birthDate),
    region: row.region,
    imageUrl: row.profile_image?.trim() || DEFAULT_PROFILE_IMAGE,
    rating: 0,
    reviewCount: 0,
    products,
    isAd: false,
    isNew: isNewSeller(row.created_at),
    recommendationScore: 0,
    popularityScore: 0,
    createdAt: createdDay,
  };
}

export function mapRowToSellerProfile(
  row: SellerProfileRow,
  seller: Seller
): SellerProfile {
  const image = row.profile_image?.trim() || DEFAULT_PROFILE_IMAGE;
  const approved = row.approval_status === 'ACTIVE';

  return {
    sellerId: row.seller_id,
    photos: [image],
    introduction: row.introduction?.trim() || '소개글이 아직 없어요.',
    personalityTags: [],
    hashtags: [],
    interests: [],
    snsLinks: {},
    verification: {
      identityVerified: false,
      adultVerified: false,
      sellerApproved: approved,
    },
    products: seller.products,
    rating: seller.rating,
    reviewCount: seller.reviewCount,
    reviews: [],
  };
}