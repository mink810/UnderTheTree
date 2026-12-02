export type ChatRole = 'BUYER' | 'SELLER';

export interface ChatConversation {
  conversationId: string;
  reservationId: string;
  myRole: ChatRole;
  counterpartName: string;
  productName: string;
  startAt: string;
  endAt: string;
  reservationStatus: string;
  canSend: boolean;
  closesAt: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  content: string;
  createdAt: string;
  isRead: boolean;
}

export interface ChatListItem {
  conversationId: string;
  reservationId: string;
  counterpartName: string;
  productName: string;
  startAt: string;
  canSend: boolean;
  lastMessage: string | null;
  lastMessageAt: string | null;
  lastMessageMine: boolean;
  unreadCount: number;
}
