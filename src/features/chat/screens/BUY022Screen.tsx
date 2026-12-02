import React from 'react';
import { useLocalSearchParams } from 'expo-router';

import ChatRoom from '../components/ChatRoom';

/** BUY-022 채팅방 (bookingId = 예약 ID) */
export default function BUY022Screen() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  return <ChatRoom reservationId={bookingId ?? ''} fallbackRoute="/chats" />;
}
