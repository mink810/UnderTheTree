import { supabase } from '@/services/supabase';

import {
  mapReviewRowToReview,
  mapReviewRowToSellerReview,
} from '../mappers/reviewDbMapper';
import { Review } from '../types/review.types';
import { ReviewRow } from '../types/reviewRow.types';

import { SellerReview } from '@/features/seller/types/seller-profile.types';

const REVIEW_SELECT = `
  review_id,
  reservation_id,
  buyer_id,
  seller_id,
  rating,
  tags,
  content,
  review_status,
  created_at,
  updated_at,
  users ( nickname )
`;

async function requireBuyerId(): Promise<string | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

function rows(data: unknown): ReviewRow[] {
  return Array.isArray(data) ? (data as ReviewRow[]) : [];
}

export const reviewSupabaseService = {
  async getByReservationId(
    reservationId: string
  ): Promise<Review | null> {
    const { data, error } = await supabase
      .from('reviews')
      .select(REVIEW_SELECT)
      .eq('reservation_id', reservationId)
      .maybeSingle();

    if (error || !data) {
      return null;
    }

    return mapReviewRowToReview(data as ReviewRow);
  },

  async hasReviewForReservation(reservationId: string): Promise<boolean> {
    const review = await this.getByReservationId(reservationId);
    return review !== null;
  },

  async listMyReviews(): Promise<Review[]> {
    const buyerId = await requireBuyerId();
    if (!buyerId) {
      return [];
    }

    const { data, error } = await supabase
      .from('reviews')
      .select(REVIEW_SELECT)
      .eq('buyer_id', buyerId)
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('[reviewSupabaseService.listMy]', error.message);
      return [];
    }

    return rows(data).map(mapReviewRowToReview);
  },

  async listVisibleBySellerId(sellerId: string): Promise<SellerReview[]> {
    const { data, error } = await supabase
      .from('reviews')
      .select(REVIEW_SELECT)
      .eq('seller_id', sellerId)
      .eq('review_status', 'VISIBLE')
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('[reviewSupabaseService.listBySeller]', error.message);
      return [];
    }

    return rows(data).map(mapReviewRowToSellerReview);
  },

  async createReview(input: {
    reservationId: string;
    sellerId: string;
    rating: number;
    tags: string[];
    content: string;
  }): Promise<Review | null> {
    const buyerId = await requireBuyerId();
    if (!buyerId) {
      return null;
    }

    const { data, error } = await supabase
      .from('reviews')
      .insert({
        reservation_id: input.reservationId,
        buyer_id: buyerId,
        seller_id: input.sellerId,
        rating: input.rating,
        tags: input.tags,
        content: input.content.trim(),
        review_status: 'VISIBLE',
      })
      .select(REVIEW_SELECT)
      .single();

    if (error) {
      if (error.code === '23505') {
        throw new Error('DUPLICATE_REVIEW');
      }
      console.warn('[reviewSupabaseService.create]', error.message);
      return null;
    }

    return mapReviewRowToReview(data as ReviewRow);
  },
};