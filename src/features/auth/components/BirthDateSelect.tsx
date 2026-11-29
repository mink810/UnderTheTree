import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { COLORS } from '@/constants/colors';
import { pad2 } from '@/features/booking/utils/time';
import { isValidBirthDate } from '@/features/auth/utils/signupValidation';

type PickerField = 'year' | 'month' | 'day';

type Props = {
  value: string;
  onChange: (yyyyMmDd: string) => void;
  /** 기본: 오늘 기준 만 14세 이상 */
  minAgeYears?: number;
  maxAgeYears?: number;
};

const PICKER_LABEL: Record<PickerField, string> = {
  year: '연도',
  month: '월',
  day: '일',
};

function parseBirthDate(value: string): {
  year: number | null;
  month: number | null;
  day: number | null;
} {
  if (!isValidBirthDate(value)) {
    return { year: null, month: null, day: null };
  }
  const [y, m, d] = value.split('-').map(Number);
  return { year: y, month: m, day: d };
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

function composeDate(
  year: number | null,
  month: number | null,
  day: number | null
): string {
  if (year == null || month == null || day == null) {
    return '';
  }
  const candidate = `${year}-${pad2(month)}-${pad2(day)}`;
  return isValidBirthDate(candidate) ? candidate : '';
}

export default function BirthDateSelect({
  value,
  onChange,
  minAgeYears = 14,
  maxAgeYears = 100,
}: Props) {
  const parsed = parseBirthDate(value);
  const [year, setYear] = useState<number | null>(parsed.year);
  const [month, setMonth] = useState<number | null>(parsed.month);
  const [day, setDay] = useState<number | null>(parsed.day);

  const [picker, setPicker] = useState<PickerField | null>(null);

  useEffect(() => {
    const next = parseBirthDate(value);
    setYear(next.year);
    setMonth(next.month);
    setDay(next.day);
  }, [value]);

  const nowYear = new Date().getFullYear();
  const yearOptions = useMemo(() => {
    const maxYear = nowYear - minAgeYears;
    const minYear = nowYear - maxAgeYears;
    const list: number[] = [];
    for (let y = maxYear; y >= minYear; y -= 1) {
      list.push(y);
    }
    return list;
  }, [maxAgeYears, minAgeYears, nowYear]);

  const monthOptions = useMemo(
    () => Array.from({ length: 12 }, (_, i) => i + 1),
    []
  );

  const dayOptions = useMemo(() => {
    if (year == null || month == null) {
      return Array.from({ length: 31 }, (_, i) => i + 1);
    }
    const count = daysInMonth(year, month);
    return Array.from({ length: count }, (_, i) => i + 1);
  }, [month, year]);

  const commit = (
    nextYear: number | null,
    nextMonth: number | null,
    nextDay: number | null
  ) => {
    let d = nextDay;
    if (nextYear != null && nextMonth != null && d != null) {
      const maxDay = daysInMonth(nextYear, nextMonth);
      if (d > maxDay) {
        d = maxDay;
      }
    }
    setYear(nextYear);
    setMonth(nextMonth);
    setDay(d);
    onChange(composeDate(nextYear, nextMonth, d));
  };

  const openPicker = (field: PickerField) => {
    setPicker(field);
  };

  const pickerOptions = useMemo(() => {
    if (picker === 'year') {
      return yearOptions;
    }
    if (picker === 'month') {
      return monthOptions;
    }
    if (picker === 'day') {
      return dayOptions;
    }
    return [];
  }, [dayOptions, monthOptions, picker, yearOptions]);

  const selectedForPicker = (field: PickerField): number | null => {
    if (field === 'year') {
      return year;
    }
    if (field === 'month') {
      return month;
    }
    return day;
  };

  const onPick = (n: number) => {
    if (!picker) {
      return;
    }
    if (picker === 'year') {
      commit(n, month, day);
    } else if (picker === 'month') {
      commit(year, n, day);
    } else {
      commit(year, month, n);
    }
    setPicker(null);
  };

  const fieldLabel = (field: PickerField, selected: number | null): string => {
    if (selected == null) {
      return field === 'year' ? '연도' : field === 'month' ? '월' : '일';
    }
    if (field === 'year') {
      return `${selected}년`;
    }
    if (field === 'month') {
      return `${selected}월`;
    }
    return `${selected}일`;
  };

  const fieldFilled = (field: PickerField): boolean => {
    if (field === 'year') {
      return year != null;
    }
    if (field === 'month') {
      return month != null;
    }
    return day != null;
  };

  return (
    <View>
      <View style={styles.row}>
        {(['year', 'month', 'day'] as const).map((field) => (
          <Pressable
            key={field}
            style={[
              styles.select,
              field !== 'day' && styles.selectGap,
              fieldFilled(field) ? styles.selectFilled : null,
            ]}
            onPress={() => openPicker(field)}
            accessibilityRole="button"
            accessibilityLabel={`${PICKER_LABEL[field]} 선택`}
          >
            <Text
              style={[
                styles.selectText,
                !fieldFilled(field) && styles.selectPlaceholder,
              ]}
            >
              {fieldLabel(field, selectedForPicker(field))}
            </Text>
            <Text style={styles.chevron}>▾</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.help}>연도 · 월 · 일을 순서대로 선택해 주세요.</Text>

      <Modal
        visible={picker != null}
        animationType="slide"
        transparent
        onRequestClose={() => setPicker(null)}
      >
        <Pressable style={styles.backdrop} onPress={() => setPicker(null)} />
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>
            {picker ? PICKER_LABEL[picker] : ''} 선택
          </Text>
          <ScrollView
            style={styles.optionList}
            keyboardShouldPersistTaps="handled"
          >
            {pickerOptions.map((n) => {
              const selected = picker != null && selectedForPicker(picker) === n;
              return (
                <Pressable
                  key={n}
                  style={[styles.optionRow, selected && styles.optionRowSelected]}
                  onPress={() => onPick(n)}
                >
                  <Text
                    style={[
                      styles.optionText,
                      selected && styles.optionTextSelected,
                    ]}
                  >
                    {picker === 'year'
                      ? `${n}년`
                      : picker === 'month'
                        ? `${n}월`
                        : `${n}일`}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <Pressable style={styles.closeBtn} onPress={() => setPicker(null)}>
            <Text style={styles.closeText}>닫기</Text>
          </Pressable>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  select: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 24,
    paddingHorizontal: 14,
    paddingVertical: 14,
    minHeight: 48,
  },
  selectGap: {
    marginRight: 8,
  },
  selectFilled: {
    borderColor: COLORS.primaryDark,
  },
  selectText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.text,
    flexShrink: 1,
  },
  selectPlaceholder: {
    color: COLORS.textMuted,
    fontWeight: '500',
  },
  chevron: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginLeft: 4,
  },
  help: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 6,
    marginBottom: 4,
    lineHeight: 17,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 16,
    paddingBottom: 24,
    paddingHorizontal: 20,
    maxHeight: '52%',
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: 12,
  },
  optionList: {
    maxHeight: 280,
  },
  optionRow: {
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  optionRowSelected: {
    backgroundColor: COLORS.primaryLight,
  },
  optionText: {
    fontSize: 16,
    color: COLORS.text,
    textAlign: 'center',
  },
  optionTextSelected: {
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  closeBtn: {
    marginTop: 12,
    alignItems: 'center',
    paddingVertical: 12,
  },
  closeText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
});