import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { COLORS } from '@/constants/colors';

type Props = {
  visible: boolean;
  title: string;
  description?: string;
  confirmLabel: string;
  onClose: () => void;
  /** 실패하면 throw — 모달은 열린 채로 남음 */
  onSubmit: (reason: string) => Promise<void>;
};

/** 열 때마다 새 key를 주면 입력값이 초기화됨 */
/** 사유 입력 바텀시트 (거절·취소). 웹에서도 동작하도록 Alert.prompt 대신 Modal 사용 */
export default function ReasonInputModal({
  visible,
  title,
  description,
  confirmLabel,
  onClose,
  onSubmit,
}: Props) {
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trimmed = reason.trim();

  const handleSubmit = async () => {
    if (!trimmed) {
      setError('사유를 입력해 주세요.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(trimmed);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : '처리하지 못했어요.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={submitting ? undefined : onClose} />
      <View style={styles.sheet}>
        <Text style={styles.title}>{title}</Text>
        {description ? <Text style={styles.desc}>{description}</Text> : null}
        <TextInput
          style={styles.input}
          value={reason}
          onChangeText={setReason}
          placeholder="구매자에게 전달될 사유를 입력해 주세요"
          placeholderTextColor={COLORS.textPlaceholder}
          multiline
          maxLength={200}
          editable={!submitting}
        />
        <Text style={styles.count}>{reason.length}/200</Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <View style={styles.row}>
          <Pressable style={styles.cancelBtn} onPress={onClose} disabled={submitting}>
            <Text style={styles.cancelText}>닫기</Text>
          </Pressable>
          <Pressable
            style={[styles.confirmBtn, (!trimmed || submitting) && styles.disabled]}
            onPress={handleSubmit}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <Text style={styles.confirmText}>{confirmLabel}</Text>
            )}
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 32,
  },
  title: { fontSize: 18, fontWeight: '900', color: COLORS.text },
  desc: { fontSize: 13, color: COLORS.textSecondary, marginTop: 6, lineHeight: 19 },
  input: {
    marginTop: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
    minHeight: 96,
    fontSize: 15,
    color: COLORS.text,
    textAlignVertical: 'top',
  },
  count: { alignSelf: 'flex-end', fontSize: 11, color: COLORS.textMuted, marginTop: 4 },
  error: { color: '#DC2626', fontSize: 13, marginTop: 6 },
  row: { flexDirection: 'row', gap: 10, marginTop: 16 },
  cancelBtn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.borderDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  confirmBtn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    backgroundColor: COLORS.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.5 },
  confirmText: { fontSize: 15, fontWeight: '800', color: COLORS.white },
});
