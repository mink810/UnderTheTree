import React from 'react';
import { useLocalSearchParams } from 'expo-router';

import ChatRoom from '../components/ChatRoom';

/** SELL-025 판매자 채팅방 */
export default function SELL025Screen() {
  const { reservationId } = useLocalSearchParams<{ reservationId: string }>();
  return <ChatRoom reservationId={reservationId ?? ''} fallbackRoute="/seller/chats" />;
}
