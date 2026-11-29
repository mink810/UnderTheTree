import { supabase } from '@/services/supabase';

type FavoriteRow = {
  favorite_id: string;
  seller_id: string;
  created_at: string;
};

async function requireBuyerId(): Promise<string | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

export const favoritesSupabaseService = {
  async listSellerIds(): Promise<string[]> {
    const buyerId = await requireBuyerId();
    if (!buyerId) {
      return [];
    }

    const { data, error } = await supabase
      .from('favorites')
      .select('seller_id')
      .eq('buyer_id', buyerId)
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('[favoritesSupabaseService.list]', error.message);
      return [];
    }

    return (data as Pick<FavoriteRow, 'seller_id'>[]).map((row) => row.seller_id);
  },

  async add(sellerId: string): Promise<boolean> {
    const buyerId = await requireBuyerId();
    if (!buyerId) {
      return false;
    }

    const { error } = await supabase.from('favorites').insert({
      buyer_id: buyerId,
      seller_id: sellerId,
    });

    if (error && error.code !== '23505') {
      console.warn('[favoritesSupabaseService.add]', error.message);
      return false;
    }

    return true;
  },

  async remove(sellerId: string): Promise<boolean> {
    const buyerId = await requireBuyerId();
    if (!buyerId) {
      return false;
    }

    const { error } = await supabase
      .from('favorites')
      .delete()
      .eq('buyer_id', buyerId)
      .eq('seller_id', sellerId);

    if (error) {
      console.warn('[favoritesSupabaseService.remove]', error.message);
      return false;
    }

    return true;
  },
};