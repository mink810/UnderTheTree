import React from 'react';
import { Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import { COLORS } from '@/constants/colors';
import { goBackOr } from '@/utils/goBackOr';

import ConversationList from '../components/ConversationList';

/** SELL-024 판매자 채팅 목록 */
export default function SELL024Screen() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={() => goBackOr(router, '/seller/my')} style={styles.back}>
          <Text style={styles.backText}>←</Text>
        </Pressable>
        <Text style={styles.title}>대화</Text>
        <View style={styles.back} />
      </View>
      <ConversationList
        role="SELLER"
        emptyHint="예약을 승인하면 구매자와 대화할 수 있어요."
        onOpen={(item) =>
          router.push({
            pathname: '/seller/chat/[reservationId]',
            params: { reservationId: item.reservationId },
          })
        }
      />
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
});
