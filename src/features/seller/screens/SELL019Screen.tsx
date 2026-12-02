import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';

import { COLORS } from '@/constants/colors';

import SellerReservationCard from '../components/SellerReservationCard';
import {
  SellerReservation,
  sellerReservationService,
} from '../services/sellerReservationService';

type Filter = 'ALL' | 'ACTIVE' | 'COMPLETED' | 'CANCELED';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'ALL', label: '전체' },
  { id: 'ACTIVE', label: '진행 중' },
  { id: 'COMPLETED', label: '이용 완료' },
  { id: 'CANCELED', label: '취소·만료' },
];

function matches(r: SellerReservation, f: Filter): boolean {
  switch (f) {
    case 'ACTIVE':
      return r.status === 'PENDING' || r.status === 'CONFIRMED';
    case 'COMPLETED':
      return r.status === 'COMPLETED';
    case 'CANCELED':
      return r.status === 'CANCELED' || r.status === 'EXPIRED' || r.status === 'NO_SHOW';
    default:
      return true;
  }
}

/** SELL-019 예약 목록 (마이 — 예약 내역). 처리는 SELL-021 예약 관리에서 */
export default function SELL019Screen() {
  const router = useRouter();
  const [items, setItems] = useState<SellerReservation[]>([]);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await sellerReservationService.listMine());
      setLoadError(null);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : '예약을 불러오지 못했어요.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/seller/my');
    }
  };

  const visible = useMemo(
    () =>
      items
        .filter((r) => matches(r, filter))
        .sort((a, b) => b.startAt.localeCompare(a.startAt)),
    [items, filter]
  );

  const activeCount = items.filter((r) => matches(r, 'ACTIVE')).length;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={goBack} style={styles.back}>
          <Text style={styles.backText}>←</Text>
        </Pressable>
        <Text style={styles.title}>예약 내역</Text>
        <View style={styles.back} />
      </View>

      <View style={styles.filters}>
        {FILTERS.map((f) => (
          <Pressable
            key={f.id}
            style={[styles.chip, filter === f.id && styles.chipOn]}
            onPress={() => setFilter(f.id)}
          >
            <Text style={[styles.chipText, filter === f.id && styles.chipTextOn]}>
              {f.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {activeCount > 0 ? (
        <Pressable style={styles.banner} onPress={() => router.push('/seller/reservations')}>
          <Text style={styles.bannerText}>
            처리할 예약 {activeCount}건 · 예약 관리에서 승인·만남 확인하기 →
          </Text>
        </Pressable>
      ) : null}

      {loading ? (
        <ActivityIndicator style={styles.loader} color={COLORS.primaryDark} />
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(r) => r.id}
          renderItem={({ item }) => <SellerReservationCard reservation={item} />}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            loadError ? <Text style={styles.error}>{loadError}</Text> : undefined
          }
          ListEmptyComponent={<Text style={styles.empty}>예약 내역이 없어요.</Text>}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
            />
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 12,
  },
  back: { width: 44, padding: 8 },
  backText: { fontSize: 22, color: COLORS.text },
  title: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  filters: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: COLORS.surfaceMuted,
  },
  chipOn: { backgroundColor: COLORS.primaryDark },
  chipText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  chipTextOn: { color: COLORS.white },
  banner: {
    marginHorizontal: 16,
    marginBottom: 4,
    padding: 12,
    borderRadius: 12,
    backgroundColor: COLORS.primaryLight,
  },
  bannerText: { fontSize: 13, fontWeight: '700', color: COLORS.primaryDark },
  loader: { marginTop: 40 },
  list: { padding: 16, paddingBottom: 40 },
  error: { color: '#DC2626', marginBottom: 12 },
  empty: { fontSize: 13, color: COLORS.textSecondary, paddingVertical: 32, textAlign: 'center' },
});
