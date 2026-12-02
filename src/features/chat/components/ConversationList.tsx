import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';

import { COLORS } from '@/constants/colors';

import { chatService } from '../services/chatService';
import { ChatListItem, ChatRole } from '../types/chat.types';

type Props = {
  role: ChatRole;
  emptyHint: string;
  onOpen: (item: ChatListItem) => void;
};

function toKst(iso: string): Date {
  return new Date(new Date(iso).getTime() + 9 * 3600 * 1000);
}

function formatWhen(iso: string | null): string {
  if (!iso) return '';
  const d = toKst(iso);
  const today = toKst(new Date().toISOString()).toISOString().slice(0, 10);
  if (d.toISOString().slice(0, 10) === today) {
    const h = d.getUTCHours();
    const m = String(d.getUTCMinutes()).padStart(2, '0');
    return `${h < 12 ? '오전' : '오후'} ${h % 12 === 0 ? 12 : h % 12}:${m}`;
  }
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`;
}

function formatDate(iso: string): string {
  const d = toKst(iso);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${hh}:${mm}`;
}

function preview(item: ChatListItem): string {
  if (!item.lastMessage) return '아직 메시지가 없어요';
  return item.lastMessageMine ? `나: ${item.lastMessage}` : item.lastMessage;
}

/** BUY-021 / SELL-024 공통 대화 목록 */
export default function ConversationList({ role, emptyHint, onOpen }: Props) {
  const [items, setItems] = useState<ChatListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await chatService.listConversations(role));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : '대화 목록을 불러오지 못했어요.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [role]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  if (loading) {
    return <ActivityIndicator style={styles.loader} color={COLORS.primaryDark} />;
  }

  return (
    <FlatList
      data={items}
      keyExtractor={(i) => i.conversationId}
      contentContainerStyle={items.length === 0 ? styles.emptyWrap : styles.list}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            load();
          }}
        />
      }
      ListHeaderComponent={error ? <Text style={styles.error}>{error}</Text> : undefined}
      ListEmptyComponent={
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>💬</Text>
          <Text style={styles.emptyTitle}>아직 대화가 없어요.</Text>
          <Text style={styles.emptySub}>{emptyHint}</Text>
        </View>
      }
      renderItem={({ item }) => (
        <Pressable style={styles.row} onPress={() => onOpen(item)}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{item.counterpartName.slice(0, 1)}</Text>
          </View>
          <View style={styles.body}>
            <View style={styles.topLine}>
              <Text style={styles.name} numberOfLines={1}>
                {item.counterpartName}
              </Text>
              <Text style={styles.when}>{formatWhen(item.lastMessageAt)}</Text>
            </View>
            <Text style={styles.product} numberOfLines={1}>
              {item.productName} · {formatDate(item.startAt)}
              {item.canSend ? '' : ' · 종료된 대화'}
            </Text>
            <View style={styles.bottomLine}>
              <Text style={styles.preview} numberOfLines={1}>
                {preview(item)}
              </Text>
              {item.unreadCount > 0 ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>
                    {item.unreadCount > 99 ? '99+' : item.unreadCount}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: 40 },
  list: { paddingBottom: 24 },
  emptyWrap: { flexGrow: 1 },
  error: { color: '#DC2626', margin: 16 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 60 },
  emptyIcon: { fontSize: 40 },
  emptyTitle: { fontSize: 16, fontWeight: '700', marginTop: 15, color: COLORS.text },
  emptySub: { fontSize: 12, color: COLORS.textSubtle, marginTop: 8 },
  row: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
    backgroundColor: COLORS.surface,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 18, fontWeight: '800', color: COLORS.primaryDark },
  body: { flex: 1, marginLeft: 12 },
  topLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { flex: 1, fontSize: 15, fontWeight: '800', color: COLORS.text },
  when: { fontSize: 11, color: COLORS.textMuted, marginLeft: 8 },
  product: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
  bottomLine: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  preview: { flex: 1, fontSize: 13, color: COLORS.textSecondary },
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    backgroundColor: COLORS.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  badgeText: { fontSize: 11, fontWeight: '800', color: COLORS.white },
});
