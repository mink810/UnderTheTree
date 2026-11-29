import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { isUuid } from '@/features/seller/services/sellerAuthService';

import { favoritesSupabaseService } from './services/favoritesSupabaseService';

type FavoritesContextType = {
  favoriteIds: string[];
  loading: boolean;
  toggleFavorite: (sellerId: string) => void;
  isFavorite: (id: string) => boolean;
  refreshFavorites: () => Promise<void>;
};

const FavoritesContext = createContext<FavoritesContextType | null>(null);

export function FavoritesProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshFavorites = useCallback(async () => {
    setLoading(true);
    try {
      const ids = await favoritesSupabaseService.listSellerIds();
      setFavoriteIds(ids);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshFavorites();
  }, [refreshFavorites]);

  const toggleFavorite = useCallback(
    (sellerId: string) => {
      const wasFavorite = favoriteIds.includes(sellerId);

      setFavoriteIds((prev) =>
        wasFavorite
          ? prev.filter((id) => id !== sellerId)
          : [...prev, sellerId]
      );

      if (!isUuid(sellerId)) {
        return;
      }

      void (async () => {
        const ok = wasFavorite
          ? await favoritesSupabaseService.remove(sellerId)
          : await favoritesSupabaseService.add(sellerId);
        if (!ok) {
          await refreshFavorites();
        }
      })();
    },
    [favoriteIds, refreshFavorites]
  );

  const value = useMemo(
    () => ({
      favoriteIds,
      loading,
      toggleFavorite,
      isFavorite: (id: string) => favoriteIds.includes(id),
      refreshFavorites,
    }),
    [favoriteIds, loading, toggleFavorite, refreshFavorites]
  );

  return (
    <FavoritesContext.Provider value={value}>
      {children}
    </FavoritesContext.Provider>
  );
}

export function useFavoritesContext() {
  const context = useContext(FavoritesContext);

  if (!context) {
    throw new Error('FavoritesProvider가 필요합니다.');
  }

  return context;
}