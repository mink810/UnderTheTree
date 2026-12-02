import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Href, useRouter } from 'expo-router';

import { COLORS } from '@/constants/colors';
import { goBackOr } from '@/utils/goBackOr';

import { chatService } from '../services/chatService';
import { ChatConversation, ChatMessage } from '../types/chat.types';
import {
  CONTACT_BLOCKED_MESSAGE,
  containsContactInfo,
  MESSAGE_MAX_LENGTH,
} from '../utils/contactFilter';

type Props = {
  reservationId: string;
  fallbackRoute: Href;
};

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

function toKst(iso: string): Date {
  return new Date(new Date(iso).getTime() + 9 * 3600 * 1000);
}

function formatTime(iso: string): string {
  const d = toKst(iso);
  const h = d.getUTCHours();
  const m = String(d.getUTCMinutes()).padStart(2, '0');
  return `${h < 12 ? '오전' : '오후'} ${h % 12 === 0 ? 12 : h % 12}:${m}`;
}

function dayKey(iso: string): string {
  return toKst(iso).toISOString().slice(0, 10);
}

function formatDay(iso: string): string {
  const d = toKst(iso);
  return `${d.getUTCFullYear()}년 ${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 ${WEEKDAYS[d.getUTCDay()]}요일`;
}

function formatSchedule(startAt: string, endAt: string): string {
  const s = toKst(startAt);
  const e = toKst(endAt);
  const hm = (d: Date) =>
    `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  return `${s.getUTCMonth() + 1}/${s.getUTCDate()} (${WEEKDAYS[s.getUTCDay()]}) ${hm(s)}~${hm(e)}`;
}

function upsert(list: ChatMessage[], m: ChatMessage): ChatMessage[] {
  const i = list.findIndex((x) => x.id === m.id);
  if (i >= 0) {
    const next = list.slice();
    next[i] = m;
    return next;
  }
  return [...list, m].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** BUY-022 / SELL-025 공통 대화방 */
export default function ChatRoom({ reservationId, fallbackRoute }: Props) {
  const router = useRouter();
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const [conv, setConv] = useState<ChatConversation | null>(null);
  const [myId, setMyId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const conversationId = conv?.conversationId;

  // 대화방 열기 + 지난 메시지
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [c, uid] = await Promise.all([
          chatService.openConversation(reservationId),
          chatService.getMyUserId(),
        ]);
        const list = await chatService.listMessages(c.conversationId);
        if (!mounted) return;
        setConv(c);
        setMyId(uid);
        setMessages(list);
        void chatService.markRead(c.conversationId);
      } catch (e) {
        if (mounted) {
          setLoadError(e instanceof Error ? e.message : '대화방을 열지 못했어요.');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [reservationId]);

  // 실시간 수신
  useEffect(() => {
    if (!conversationId) return undefined;
    return chatService.subscribe(conversationId, {
      onInsert: (m) => {
        setMessages((prev) => upsert(prev, m));
        if (m.senderId !== myId) {
          void chatService.markRead(conversationId);
        }
      },
      onUpdate: (m) => setMessages((prev) => upsert(prev, m)),
      onStatus: (status) => {
        // 끊겼다가 다시 연결되면 그 사이 메시지 다시 받기
        if (status === 'SUBSCRIBED') {
          chatService
            .listMessages(conversationId)
            .then((list) => setMessages((prev) => list.reduce(upsert, prev)))
            .catch(() => undefined);
        }
      },
    });
  }, [conversationId, myId]);

  const scrollToEnd = useCallback(() => {
    requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: false }));
  }, []);

  const trimmed = text.trim();
  const tooLong = trimmed.length > MESSAGE_MAX_LENGTH;
  const hasContact = trimmed.length > 0 && containsContactInfo(trimmed);
  const canSubmit = !!conv?.canSend && trimmed.length > 0 && !tooLong && !hasContact && !sending;

  const handleSend = async () => {
    if (!conv || !canSubmit) return;
    setSending(true);
    setSendError(null);
    try {
      const m = await chatService.sendMessage(conv.conversationId, trimmed);
      setMessages((prev) => upsert(prev, m));
      setText('');
      scrollToEnd();
    } catch (e) {
      setSendError(e instanceof Error ? e.message : '보내지 못했어요.');
      if (e instanceof Error && 'code' in e && e.code === 'CHAT_CLOSED') {
        setConv({ ...conv, canSend: false });
      }
    } finally {
      setSending(false);
    }
  };

  const renderItem = ({ item, index }: { item: ChatMessage; index: number }) => {
    const mine = item.senderId === myId;
    const prev = messages[index - 1];
    const showDay = !prev || dayKey(prev.createdAt) !== dayKey(item.createdAt);
    return (
      <View>
        {showDay ? <Text style={styles.day}>{formatDay(item.createdAt)}</Text> : null}
        <View style={[styles.row, mine ? styles.rowMine : styles.rowOther]}>
          {mine ? (
            <View style={styles.meta}>
              {item.isRead ? null : <Text style={styles.unread}>1</Text>}
              <Text style={styles.time}>{formatTime(item.createdAt)}</Text>
            </View>
          ) : null}
          <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleOther]}>
            <Text style={[styles.bubbleText, mine && styles.bubbleTextMine]}>{item.content}</Text>
          </View>
          {mine ? null : (
            <View style={styles.meta}>
              <Text style={styles.time}>{formatTime(item.createdAt)}</Text>
            </View>
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable onPress={() => goBackOr(router, fallbackRoute)} style={styles.back}>
          <Text style={styles.backIcon}>←</Text>
        </Pressable>
        <View style={styles.headerCenter}>
          <Text style={styles.title} numberOfLines={1}>
            {conv?.counterpartName ?? '대화'}
          </Text>
          {conv ? (
            <Text style={styles.subtitle} numberOfLines={1}>
              {conv.productName} · {formatSchedule(conv.startAt, conv.endAt)}
            </Text>
          ) : null}
        </View>
        <View style={styles.back} />
      </View>

      {loading ? (
        <ActivityIndicator style={styles.loader} color={COLORS.primaryDark} />
      ) : loadError ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{loadError}</Text>
        </View>
      ) : (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.notice}>
            <Text style={styles.noticeText}>
              {conv?.canSend
                ? '안전한 만남을 위해 연락처·메신저 ID는 보낼 수 없어요. 대화는 데이트 종료 24시간 후까지 가능해요.'
                : '대화 기간이 끝났어요. 지난 대화는 계속 볼 수 있어요.'}
            </Text>
          </View>

          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(m) => m.id}
            renderItem={renderItem}
            contentContainerStyle={styles.list}
            onContentSizeChange={scrollToEnd}
            ListEmptyComponent={
              <Text style={styles.empty}>
                {conv?.canSend ? '첫 메시지를 보내 보세요.' : '주고받은 메시지가 없어요.'}
              </Text>
            }
          />

          {conv?.canSend ? (
            <View style={styles.inputArea}>
              {hasContact || tooLong || sendError ? (
                <Text style={styles.inputError}>
                  {hasContact
                    ? CONTACT_BLOCKED_MESSAGE
                    : tooLong
                      ? `메시지는 ${MESSAGE_MAX_LENGTH}자까지 보낼 수 있어요.`
                      : sendError}
                </Text>
              ) : null}
              <View style={styles.inputRow}>
                <TextInput
                  style={styles.input}
                  value={text}
                  onChangeText={(v) => {
                    setText(v);
                    if (sendError) setSendError(null);
                  }}
                  placeholder="메시지를 입력하세요"
                  placeholderTextColor={COLORS.textPlaceholder}
                  multiline
                  editable={!sending}
                  onKeyPress={(e) => {
                    // 웹: Enter로 보내기, Shift+Enter 줄바꿈
                    const ne = e.nativeEvent as unknown as { key: string; shiftKey?: boolean };
                    if (Platform.OS === 'web' && ne.key === 'Enter' && !ne.shiftKey) {
                      (e as unknown as { preventDefault: () => void }).preventDefault();
                      void handleSend();
                    }
                  }}
                />
                <Pressable
                  style={[styles.sendBtn, !canSubmit && styles.sendBtnOff]}
                  disabled={!canSubmit}
                  onPress={handleSend}
                >
                  {sending ? (
                    <ActivityIndicator color={COLORS.white} size="small" />
                  ) : (
                    <Text style={styles.sendText}>전송</Text>
                  )}
                </Pressable>
              </View>
            </View>
          ) : (
            <View style={styles.closedBar}>
              <Text style={styles.closedText}>메시지를 보낼 수 없는 대화예요.</Text>
            </View>
          )}
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 56,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
    backgroundColor: COLORS.surface,
  },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  backIcon: { fontSize: 22, color: COLORS.text },
  headerCenter: { flex: 1, alignItems: 'center' },
  title: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  subtitle: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
  loader: { marginTop: 40 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  errorText: { color: COLORS.textSecondary, textAlign: 'center', lineHeight: 20 },
  notice: {
    marginHorizontal: 12,
    marginTop: 10,
    padding: 10,
    borderRadius: 10,
    backgroundColor: COLORS.primaryLighter,
  },
  noticeText: { fontSize: 11, color: COLORS.textSecondary, lineHeight: 16, textAlign: 'center' },
  list: { padding: 12, paddingBottom: 16, flexGrow: 1 },
  empty: { textAlign: 'center', color: COLORS.textMuted, marginTop: 40, fontSize: 13 },
  day: {
    alignSelf: 'center',
    fontSize: 11,
    color: COLORS.textMuted,
    marginVertical: 10,
  },
  row: { flexDirection: 'row', alignItems: 'flex-end', marginVertical: 3 },
  rowMine: { justifyContent: 'flex-end' },
  rowOther: { justifyContent: 'flex-start' },
  bubble: { maxWidth: '72%', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16 },
  bubbleMine: { backgroundColor: COLORS.primaryDark, borderBottomRightRadius: 4 },
  bubbleOther: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderBottomLeftRadius: 4,
  },
  bubbleText: { fontSize: 14, lineHeight: 20, color: COLORS.text },
  bubbleTextMine: { color: COLORS.white },
  meta: { marginHorizontal: 6, alignItems: 'flex-end' },
  unread: { fontSize: 10, fontWeight: '800', color: COLORS.primaryDark },
  time: { fontSize: 10, color: COLORS.textMuted },
  inputArea: {
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 10,
  },
  inputError: { fontSize: 12, color: '#DC2626', marginBottom: 6 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 120,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 9,
    fontSize: 14,
    color: COLORS.text,
  },
  sendBtn: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: COLORS.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnOff: { opacity: 0.45 },
  sendText: { color: COLORS.white, fontWeight: '800', fontSize: 14 },
  closedBar: {
    padding: 14,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
    backgroundColor: COLORS.surfaceGray,
    alignItems: 'center',
  },
  closedText: { fontSize: 13, color: COLORS.textMuted },
});
