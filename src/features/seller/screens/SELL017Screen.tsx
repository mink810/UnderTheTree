import React, { useCallback, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';

import { COLORS } from '@/constants/colors';
import { formatDateKey } from '@/features/booking/utils/time';
import { appAlert } from '@/utils/appAlert';

import SellerOpenSlotModal from '../components/SellerOpenSlotModal';
import SellerScheduleCalendar from '../components/SellerScheduleCalendar';
import { sellerScheduleService } from '../services/sellerScheduleService';
import {
  DayMarkerKind,
  SellerScheduleSlot,
  SellerSlotStatus,
  SlotRepeatRule,
} from '../types/seller-schedule.types';
import { expandRepeatDates } from '../utils/sellerScheduleRepeat';
import {
  formatKoreanWeekday,
  isPastDateKey,
  isSlotEndBeforeNow,
  isValidTimeRange,
} from '../utils/sellerScheduleTime';

const STATUS_LABEL: Record<SellerSlotStatus, string> = {
  OPEN: '예약 가능',
  RESERVED: '예약 완료',
  CLOSED: '마감',
  COMPLETED: '이용 완료',
  CANCELLED: '예약 취소',
};

function markerForDay(slots: SellerScheduleSlot[]): DayMarkerKind {
  if (slots.length === 0) {
    return 'none';
  }
  const actionable = slots.filter(
    (s) => s.status !== 'CLOSED' && s.status !== 'CANCELLED'
  );
  if (actionable.length === 0) {
    return 'none';
  }
  const hasReserved = actionable.some(
    (s) => s.status === 'RESERVED' || s.status === 'COMPLETED'
  );
  const hasOpen = actionable.some((s) => s.status === 'OPEN');
  if (hasReserved && hasOpen) {
    return 'mixed';
  }
  if (hasReserved) {
    return 'mixed';
  }
  return 'open';
}

function statusBadgeStyle(status: SellerSlotStatus) {
  switch (status) {
    case 'OPEN':
      return { bg: '#E8F5E9', fg: '#2E7D32' };
    case 'RESERVED':
    case 'COMPLETED':
      return { bg: '#FFEBEE', fg: '#C62828' };
    case 'CLOSED':
      return { bg: COLORS.surfaceMuted, fg: COLORS.textMuted };
    case 'CANCELLED':
      return { bg: '#FFF3E0', fg: '#E65100' };
    default:
      return { bg: COLORS.surfaceMuted, fg: COLORS.text };
  }
}

/** SELL-017 예약 가능 일정 관리 */
export default function SELL017Screen() {
  const router = useRouter();
  const today = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDate, setSelectedDate] = useState<Date>(today);
  const [allSlots, setAllSlots] = useState<SellerScheduleSlot[]>([]);
  const [openModal, setOpenModal] = useState(false);
  const [editSlot, setEditSlot] = useState<SellerScheduleSlot | null>(null);
  const [actionSlot, setActionSlot] = useState<SellerScheduleSlot | null>(null);

  const load = useCallback(async () => {
    const list = await sellerScheduleService.listSlots();
    setAllSlots(list);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const selectedKey = formatDateKey(selectedDate);
  const daySlots = useMemo(
    () =>
      allSlots
        .filter((s) => s.date === selectedKey)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [allSlots, selectedKey]
  );

  const openCount = daySlots.filter((s) => s.status === 'OPEN').length;

  const getMarker = useCallback(
    (dateKey: string): DayMarkerKind => {
      const day = allSlots.filter((s) => s.date === dateKey);
      return markerForDay(day);
    },
    [allSlots]
  );

  const showError = (err: unknown) => {
    const code =
      err instanceof Error ? err.message : 'UNKNOWN';
    const map: Record<string, string> = {
      DUPLICATE_SLOT: '동일한 시간대에 이미 슬롯이 있어요.',
      NOT_EDITABLE: '예약된 슬롯은 수정할 수 없어요.',
      NOT_DELETABLE: '예약된 슬롯은 삭제할 수 없어요.',
      NOT_FOUND: '슬롯을 찾을 수 없어요.',
      NOT_ALLOWED: '승인된 판매자만 일정을 등록·수정할 수 있어요.',
      NOT_SELLER: '판매자 계정으로 로그인해 주세요.',
      INVALID_TIME: '종료 시간은 시작 시간보다 늦어야 해요.',
    };
    appAlert('안내', map[code] ?? '저장에 실패했어요. 다시 시도해 주세요.');
  };

  const handleOpenSlots = async (payload: {
    startTime: string;
    endTime: string;
    repeat: SlotRepeatRule;
  }) => {
    if (!isValidTimeRange(payload.startTime, payload.endTime)) {
      appAlert('안내', '종료 시간은 시작 시간보다 늦어야 해요.');
      return;
    }

    const anchorKey = editSlot ? editSlot.date : selectedKey;
    if (isPastDateKey(anchorKey, today)) {
      appAlert('안내', '과거 날짜에는 슬롯을 등록할 수 없어요.');
      return;
    }

    if (editSlot) {
      try {
        await sellerScheduleService.updateOpenSlot(editSlot.id, {
          startTime: payload.startTime,
          endTime: payload.endTime,
        });
        setEditSlot(null);
        await load();
      } catch (e) {
        showError(e);
        throw e;
      }
      return;
    }

    const dates = expandRepeatDates(anchorKey, payload.repeat, today);
    let opened = 0;
    const failures: string[] = [];
    for (const date of dates) {
      if (isPastDateKey(date, today)) {
        continue;
      }
      try {
        await sellerScheduleService.openSlot({
          date,
          startTime: payload.startTime,
          endTime: payload.endTime,
        });
        opened += 1;
      } catch (e) {
        if (e instanceof Error && e.message === 'DUPLICATE_SLOT') {
          failures.push(date);
        } else {
          showError(e);
          throw e;
        }
      }
    }
    await load();
    if (opened === 0 && failures.length > 0) {
      appAlert('안내', '선택한 날짜에 중복되는 시간대가 있어 등록되지 않았어요.');
    } else if (failures.length > 0) {
      appAlert(
        '등록 완료',
        `${opened}개 슬롯을 열었어요. 중복으로 건너뛴 날짜: ${failures.length}건`
      );
    }
  };

  const confirmDelete = (slot: SellerScheduleSlot) => {
    appAlert('슬롯 삭제', `${slot.startTime} ~ ${slot.endTime} 슬롯을 삭제할까요?`, [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제',
        style: 'destructive',
        onPress: () => {
          void sellerScheduleService.deleteSlot(slot.id).then(load).catch(showError);
        },
      },
    ]);
  };

  /** 슬롯 상태별로 할 수 있는 일 */
  const slotActions = (
    slot: SellerScheduleSlot
  ): { text: string; destructive?: boolean; onPress: () => void }[] => {
    const setStatus = (status: 'OPEN' | 'CLOSED') => () => {
      void sellerScheduleService
        .setSlotStatus(slot.id, status)
        .then(load)
        .catch(showError);
    };
    if (slot.status === 'OPEN') {
      return [
        {
          text: '슬롯 수정',
          onPress: () => {
            setEditSlot(slot);
            setOpenModal(true);
          },
        },
        { text: '슬롯 마감', onPress: setStatus('CLOSED') },
        { text: '슬롯 삭제', destructive: true, onPress: () => confirmDelete(slot) },
      ];
    }
    if (slot.status === 'CLOSED' || slot.status === 'CANCELLED') {
      return [
        { text: '다시 열기', onPress: setStatus('OPEN') },
        { text: '슬롯 삭제', destructive: true, onPress: () => confirmDelete(slot) },
      ];
    }
    return [];
  };

  const onSlotPress = (slot: SellerScheduleSlot) => {
    if (slotActions(slot).length === 0) {
      appAlert(`${slot.startTime} ~ ${slot.endTime}`, `${STATUS_LABEL[slot.status]} 슬롯은 변경할 수 없어요.`);
      return;
    }
    setActionSlot(slot);
  };

  const closeAllOpen = () => {
    appAlert(
      '선택 날짜 전체 마감',
      '예약 가능(OPEN) 상태인 슬롯을 모두 마감할까요?',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '마감',
          onPress: () => {
            void sellerScheduleService
              .closeAllOpenOnDate(selectedKey)
              .then((n) => {
                if (n === 0) {
                  appAlert('안내', '마감할 예약 가능 슬롯이 없어요.');
                }
                return load();
              })
              .catch(showError);
          },
        },
      ]
    );
  };

  const monthPart = selectedDate.getMonth() + 1;
  const dayPart = selectedDate.getDate();
  const weekday = formatKoreanWeekday(selectedKey);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.back}>
          <Text style={styles.backText}>←</Text>
        </Pressable>
        <Text style={styles.title}>예약 일정 관리</Text>
        <View style={styles.back} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <SellerScheduleCalendar
          year={viewYear}
          month={viewMonth}
          selectedDate={selectedDate}
          today={today}
          getMarker={getMarker}
          onSelectDate={setSelectedDate}
          onPrevMonth={() => {
            if (viewMonth === 0) {
              setViewYear((y) => y - 1);
              setViewMonth(11);
            } else {
              setViewMonth((m) => m - 1);
            }
          }}
          onNextMonth={() => {
            if (viewMonth === 11) {
              setViewYear((y) => y + 1);
              setViewMonth(0);
            } else {
              setViewMonth((m) => m + 1);
            }
          }}
        />

        <View style={styles.dayHeader}>
          <Text style={styles.dayTitle}>
            {monthPart}월 {dayPart}일 {weekday}요일
          </Text>
          {openCount > 0 ? (
            <View style={styles.openBadge}>
              <Text style={styles.openBadgeText}>{openCount}개 슬롯 오픈</Text>
            </View>
          ) : null}
        </View>

        {daySlots.length === 0 ? (
          <Text style={styles.emptySlots}>등록된 슬롯이 없어요.</Text>
        ) : (
          daySlots.map((slot) => {
            const badge = statusBadgeStyle(slot.status);
            const ended = isSlotEndBeforeNow(
              slot.date,
              slot.endTime,
              new Date()
            );
            return (
              <Pressable
                key={slot.id}
                style={[styles.slotRow, ended && styles.slotRowEnded]}
                disabled={ended}
                onPress={() => onSlotPress(slot)}
              >
                <Text style={styles.slotTime}>
                  {slot.startTime} ~ {slot.endTime}
                </Text>
                <View style={[styles.statusBadge, { backgroundColor: badge.bg }]}>
                  <Text style={[styles.statusText, { color: badge.fg }]}>
                    {STATUS_LABEL[slot.status]}
                  </Text>
                </View>
              </Pressable>
            );
          })
        )}

        <Pressable
          style={styles.primaryBtn}
          onPress={() => {
            if (isPastDateKey(selectedKey, today)) {
              appAlert('안내', '과거 날짜에는 슬롯을 등록할 수 없어요.');
              return;
            }
            setEditSlot(null);
            setOpenModal(true);
          }}
        >
          <Text style={styles.primaryBtnText}>+ 슬롯 열기</Text>
        </Pressable>

        <Pressable style={styles.secondaryBtn} onPress={closeAllOpen}>
          <Text style={styles.secondaryBtnText}>선택 날짜 전체 마감</Text>
        </Pressable>
      </ScrollView>

      {openModal ? (
        <SellerOpenSlotModal
          key={editSlot?.id ?? `new-${selectedKey}`}
          visible
          dateKey={editSlot?.date ?? selectedKey}
          title={editSlot ? '슬롯 수정' : '슬롯 열기'}
          initialStart={editSlot?.startTime ?? '14:00'}
          initialEnd={editSlot?.endTime ?? '15:00'}
          showRepeat={!editSlot}
          onClose={() => {
            setOpenModal(false);
            setEditSlot(null);
          }}
          onSubmit={handleOpenSlots}
        />
      ) : null}

      <Modal
        visible={actionSlot !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setActionSlot(null)}
      >
        <Pressable style={styles.sheetBackdrop} onPress={() => setActionSlot(null)} />
        {actionSlot ? (
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>
              {actionSlot.startTime} ~ {actionSlot.endTime}
            </Text>
            <Text style={styles.sheetSub}>{STATUS_LABEL[actionSlot.status]}</Text>
            {slotActions(actionSlot).map((action) => (
              <Pressable
                key={action.text}
                style={styles.sheetRow}
                onPress={() => {
                  setActionSlot(null);
                  action.onPress();
                }}
              >
                <Text
                  style={[styles.sheetRowText, action.destructive && styles.sheetDanger]}
                >
                  {action.text}
                </Text>
              </Pressable>
            ))}
            <Pressable style={styles.sheetRow} onPress={() => setActionSlot(null)}>
              <Text style={[styles.sheetRowText, styles.sheetCancel]}>닫기</Text>
            </Pressable>
          </View>
        ) : null}
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 16,
    paddingBottom: 24,
  },
  sheetTitle: { fontSize: 16, fontWeight: '800', textAlign: 'center', color: COLORS.text },
  sheetSub: {
    fontSize: 13,
    textAlign: 'center',
    color: COLORS.textMuted,
    marginTop: 4,
    marginBottom: 8,
  },
  sheetRow: { paddingVertical: 14, paddingHorizontal: 24 },
  sheetRowText: { fontSize: 15, color: COLORS.text, textAlign: 'center' },
  sheetDanger: { color: COLORS.primary, fontWeight: '700' },
  sheetCancel: { color: COLORS.textMuted },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  back: { width: 44, height: 44, justifyContent: 'center' },
  backText: { fontSize: 22, color: COLORS.text },
  title: {
    flex: 1,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '900',
    color: COLORS.text,
  },
  scroll: { paddingHorizontal: 20, paddingBottom: 32 },
  dayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    marginBottom: 12,
  },
  dayTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  openBadge: {
    backgroundColor: '#E8F5E9',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  openBadgeText: { fontSize: 12, fontWeight: '700', color: '#2E7D32' },
  emptySlots: {
    fontSize: 14,
    color: COLORS.textMuted,
    marginBottom: 16,
  },
  slotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  slotRowEnded: { opacity: 0.45 },
  slotTime: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  statusText: { fontSize: 12, fontWeight: '700' },
  primaryBtn: {
    marginTop: 20,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  secondaryBtn: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: COLORS.surface,
  },
  secondaryBtnText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
});
