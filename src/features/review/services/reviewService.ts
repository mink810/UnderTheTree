import { isUuid } from '@/features/seller/services/sellerAuthService';
import { supabase } from '@/services/supabase';

import { bookingService } from '../../booking/services/bookingService';
import { sellerService } from '../../seller/services/sellerService';
import { MOCK_REVIEWS } from '../data/review.mock';
import { ReviewListItem } from '../types/review-list.types';
import { CreateReviewInput, Review } from '../types/review.types';

import { reviewSupabaseService } from './reviewSupabaseService';

let mockStore = [...MOCK_REVIEWS];

function createMockId(): string {
  return `rev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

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
  async getReviewsByBuyerId(): Promise<Review[]> {
    const fromDb = await reviewSupabaseService.listMyReviews();
    if (fromDb.length > 0) {
      return fromDb;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      return fromDb;
    }

    return [...mockStore];
  },

  async getReviewListItems(): Promise<ReviewListItem[]> {
    const reviews = await this.getReviewsByBuyerId();
    return buildListItems(reviews);
  },

  async getReviewByBookingId(
    bookingId: string
  ): Promise<Review | undefined> {
    if (isUuid(bookingId)) {
      const review = await reviewSupabaseService.getByReservationId(bookingId);
      if (review) {
        return review;
      }
    }

    return mockStore.find((review) => review.bookingId === bookingId);
  },

  async hasReview(bookingId: string): Promise<boolean> {
    if (isUuid(bookingId)) {
      return reviewSupabaseService.hasReviewForReservation(bookingId);
    }

    return mockStore.some((review) => review.bookingId === bookingId);
  },

  async createReview(input: CreateReviewInput): Promise<Review> {
    if (isUuid(input.bookingId) && isUuid(input.sellerId)) {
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
    }

    const exists = mockStore.some(
      (review) => review.bookingId === input.bookingId
    );

    if (exists) {
      throw new Error('DUPLICATE_REVIEW');
    }

    const review: Review = {
      id: createMockId(),
      ...input,
      createdAt: new Date().toISOString(),
    };

    mockStore = [...mockStore, review];
    return review;
  },

  async listVisibleSellerReviews(sellerId: string) {
    if (isUuid(sellerId)) {
      return reviewSupabaseService.listVisibleBySellerId(sellerId);
    }
    return [];
  },
};