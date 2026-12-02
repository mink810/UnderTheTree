import type { RealtimeChannel } from '@supabase/supabase-js';

import { supabase } from '@/services/supabase';

import {
  ChatConversation,
  ChatListItem,
  ChatMessage,
  ChatRole,
} from '../types/chat.types';
import { CONTACT_BLOCKED_MESSAGE } from '../utils/contactFilter';

/** 대화 — 서버 함수는 docs/supabase-chat.sql */

const ERROR_MESSAGES: Record<string, string> = {
  NOT_AUTHENTICATED: '로그인이 필요해요.',
  RESERVATION_NOT_FOUND: '예약을 찾을 수 없어요.',
  CONVERSATION_NOT_FOUND: '대화방을 찾을 수 없어요.',
  CHAT_NOT_AVAILABLE: '판매자가 승인한 예약부터 대화할 수 있어요.',
  CHAT_CLOSED: '대화 기간(데이트 종료 후 24시간)이 끝나 메시지를 보낼 수 없어요.',
  MESSAGE_EMPTY: '메시지를 입력해 주세요.',
  MESSAGE_TOO_LONG: '메시지는 500자까지 보낼 수 있어요.',
  CONTACT_INFO_BLOCKED: CONTACT_BLOCKED_MESSAGE,
};

export class ChatError extends Error {
  constructor(
    message: string,
    readonly code: string
  ) {
    super(message);
  }
}

function toChatError(error: { message?: string } | null): ChatError {
  const code = error?.message ?? '';
  return new ChatError(
    ERROR_MESSAGES[code] ?? '처리하지 못했어요. 잠시 후 다시 시도해 주세요.',
    code
  );
}

type MessageRow = {
  message_id: string;
  conversation_id: string;
  sender_id: string;
  content: string | null;
  created_at: string;
  is_read: boolean;
};

function mapMessage(row: MessageRow): ChatMessage {
  return {
    id: row.message_id,
    conversationId: row.conversation_id,
    senderId: row.sender_id,
    content: row.content ?? '',
    createdAt: row.created_at,
    isRead: Boolean(row.is_read),
  };
}

export const chatService = {
  async getMyUserId(): Promise<string | null> {
    const { data } = await supabase.auth.getSession();
    return data.session?.user.id ?? null;
  },

  async openConversation(reservationId: string): Promise<ChatConversation> {
    const { data, error } = await supabase.rpc('open_conversation', {
      p_reservation_id: reservationId,
    });
    if (error) throw toChatError(error);
    const d = data as Record<string, unknown>;
    return {
      conversationId: String(d.conversation_id),
      reservationId: String(d.reservation_id),
      myRole: d.my_role as ChatRole,
      counterpartName: String(d.counterpart_name ?? ''),
      productName: String(d.product_name ?? ''),
      startAt: String(d.start_at),
      endAt: String(d.end_at),
      reservationStatus: String(d.reservation_status),
      canSend: Boolean(d.can_send),
      closesAt: String(d.closes_at),
    };
  },

  async listMessages(conversationId: string): Promise<ChatMessage[]> {
    const { data, error } = await supabase
      .from('messages')
      .select('message_id, conversation_id, sender_id, content, created_at, is_read')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true })
      .limit(500);
    if (error) throw toChatError(error);
    return ((data ?? []) as MessageRow[]).map(mapMessage);
  },

  async sendMessage(conversationId: string, content: string): Promise<ChatMessage> {
    const { data, error } = await supabase.rpc('send_message', {
      p_conversation_id: conversationId,
      p_content: content,
    });
    if (error) throw toChatError(error);
    return mapMessage(data as MessageRow);
  },

  async markRead(conversationId: string): Promise<void> {
    const { error } = await supabase.rpc('mark_conversation_read', {
      p_conversation_id: conversationId,
    });
    if (error) console.warn('[chatService.markRead]', error.message);
  },

  async listConversations(role: ChatRole): Promise<ChatListItem[]> {
    const { data, error } = await supabase.rpc('get_my_conversations', { p_role: role });
    if (error) throw toChatError(error);
    return ((data ?? []) as Record<string, unknown>[]).map((d) => ({
      conversationId: String(d.conversation_id),
      reservationId: String(d.reservation_id),
      counterpartName: String(d.counterpart_name ?? ''),
      productName: String(d.product_name ?? ''),
      startAt: String(d.start_at),
      canSend: Boolean(d.can_send),
      lastMessage: (d.last_message as string | null) ?? null,
      lastMessageAt: (d.last_message_at as string | null) ?? null,
      lastMessageMine: Boolean(d.last_message_mine),
      unreadCount: Number(d.unread_count ?? 0),
    }));
  },

  /** 새 메시지·읽음 표시 실시간 수신. 반환 함수로 구독 해제 */
  subscribe(
    conversationId: string,
    handlers: {
      onInsert: (m: ChatMessage) => void;
      onUpdate: (m: ChatMessage) => void;
      onStatus?: (status: string) => void;
    }
  ): () => void {
    const channel: RealtimeChannel = supabase
      .channel(`chat:${conversationId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => handlers.onInsert(mapMessage(payload.new as MessageRow))
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => handlers.onUpdate(mapMessage(payload.new as MessageRow))
      )
      .subscribe((status) => handlers.onStatus?.(status));

    return () => {
      void supabase.removeChannel(channel);
    };
  },
};
