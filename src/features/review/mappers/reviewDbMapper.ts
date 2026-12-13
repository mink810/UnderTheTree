import { SellerReview } from '@/features/seller/types/seller-profile.types';

import { Review } from '../types/review.types';
import { ReviewRow } from '../types/reviewRow.types';

function buyerNickname(row: ReviewRow): string {
  const u = row.users;
  if (!u) {
    return '구매자';
  }
  if (Array.isArray(u)) {
    return u[0]?.nickname ?? '구매자';
  }
  return u.nickname ?? '구매자';
}

export function mapReviewRowToReview(row: ReviewRow): Review {
  return {
    id: row.review_id,
    bookingId: row.reservation_id,
    sellerId: row.seller_id,
    buyerId: row.buyer_id,
    rating: row.rating,
    tags: Array.isArray(row.tags) ? row.tags : [],
    content: row.content?.trim() ?? '',
    images: [],
    createdAt: row.created_at,
  };
}

export function mapReviewRowToSellerReview(row: ReviewRow): SellerReview {
  return {
    id: row.review_id,
    reviewerNickname: buyerNickname(row),
    rating: row.rating,
    content: row.content?.trim() ?? '',
    createdAt: row.created_at.slice(0, 10),
  };
}