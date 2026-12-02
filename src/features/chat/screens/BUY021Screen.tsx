import React from 'react';
import { SafeAreaView, StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';

import { COLORS } from '@/constants/colors';

import ConversationList from '../components/ConversationList';

/** BUY-021 채팅 목록 */
export default function BUY021Screen() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>대화</Text>
      <ConversationList
        role="BUYER"
        emptyHint="판매자가 예약을 승인하면 대화를 시작할 수 있어요."
        onOpen={(item) =>
          router.push({
            pathname: '/chat/[bookingId]',
            params: { bookingId: item.reservationId },
          })
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  title: { fontSize: 25, fontWeight: '900', margin: 20, color: COLORS.text },
});
