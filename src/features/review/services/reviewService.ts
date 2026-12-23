import { isUuid } from '@/features/seller/services/sellerAuthService';

import { bookingService } from '../../booking/services/bookingService';
import { sellerService } from '../../seller/services/sellerService';
import { ReviewListItem } from '../types/review-list.types';
import { CreateReviewInput, Review } from '../types/review.types';

import { reviewSupabaseService } from './reviewSupabaseService';

async function buildListItems(reviews: Review[]): Promise<ReviewListItem[]> {
  const items: ReviewListItem[] = [];

  for (const review of reviews) {
    const booking = await bookingService.getBookingById(review.bookingId);
    const seller = await sellerService.getSellerById(review.sellerId);

    items.push({
      review,
      sellerNickname: booking?.sellerNickname ?? seller?.nickname ?? '판매자',
      sellerAge: booking?.sellerAge ?? seller?.age ?? 0,
      sellerImageUrl:
        seller?.imageUrl ??
        booking?.productImage ??
        'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200',
      productName: booking?.productName ?? '데이트 상품',
      bookingDate: booking?.date ?? review.createdAt.slice(0, 10),
    });
  }

  return items;
}

export const reviewService = {
  /** 비로그인이면 빈 배열 */
  async getReviewsByBuyerId(): Promise<Review[]> {
    return reviewSupabaseService.listMyReviews();
  },

  async getReviewListItems(): Promise<ReviewListItem[]> {
    const reviews = await this.getReviewsByBuyerId();
    return buildListItems(reviews);
  },

  /** 비로그인·없는 후기면 undefined */
  async getReviewByBookingId(
    bookingId: string
  ): Promise<Review | undefined> {
    if (!isUuid(bookingId)) {
      return undefined;
    }
    const review = await reviewSupabaseService.getByReservationId(bookingId);
    return review ?? undefined;
  },

  async hasReview(bookingId: string): Promise<boolean> {
    if (!isUuid(bookingId)) {
      return false;
    }
    return reviewSupabaseService.hasReviewForReservation(bookingId);
  },

  /** 비로그인·잘못된 id·등록 실패면 CREATE_FAILED, 중복이면 DUPLICATE_REVIEW 오류 */
  async createReview(input: CreateReviewInput): Promise<Review> {
    if (!isUuid(input.bookingId) || !isUuid(input.sellerId)) {
      throw new Error('CREATE_FAILED');
    }

    const created = await reviewSupabaseService.createReview({
      reservationId: input.bookingId,
      sellerId: input.sellerId,
      rating: input.rating,
      tags: input.tags,
      content: input.content,
    });

    if (!created) {
      throw new Error('CREATE_FAILED');
    }

    return created;
  },

  async listVisibleSellerReviews(sellerId: string) {
    if (isUuid(sellerId)) {
      return reviewSupabaseService.listVisibleBySellerId(sellerId);
    }
    return [];
  },
};
