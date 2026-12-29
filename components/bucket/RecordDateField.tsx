import dayjs from 'dayjs';
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/atoms';
import { DatePickerSheet } from '@/components/bucket/DatePickerSheet';
import { dayCount } from '@/lib/bucket/types';
import { DATE_FORMAT, todayKey } from '@/lib/date';

type RecordDateFieldProps = {
  /** '언제 탐방했어요?' */
  label: string;
  /** 해낸 날 (기간이면 끝난 날) */
  date: string;
  /** 기간이면 시작한 날 */
  startDate: string | null;
  onChangeDate: (date: string) => void;
  onChangeStart: (startDate: string | null) => void;
  /** 날짜 칸 아래 작은 안내 */
  hint?: string | null;
};

/** 기록의 날짜 칸: 하루 또는 기간 */
export function RecordDateField({
  label,
  date,
  startDate,
  onChangeDate,
  onChangeStart,
  hint,
}: RecordDateFieldProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [startPickerOpen, setStartPickerOpen] = useState(false);
  const isToday = date === todayKey();
  // 끝난 날을 시작한 날보다 앞으로 옮기면 시작한 날도 같이 당긴다
  const changeDate = (next: string) => {
    onChangeDate(next);
    if (startDate && startDate > next) onChangeStart(next);
  };
  const moveDate = (days: number) =>
    changeDate(dayjs(date).add(days, 'day').format(DATE_FORMAT));
  // 기간 칸 날짜: 둘 다 올해면 '10월 29일 (목)', 아니면 '25.12.30 (화)'
  const rangeLabel = (value: string) => {
    const thisYear = dayjs().year();
    const crossYear =
      dayjs(startDate ?? date).year() !== thisYear ||
      dayjs(date).year() !== thisYear;
    return dayjs(value).format(crossYear ? 'YY.M.D (dd)' : 'M월 D일 (dd)');
  };
  const togglePeriod = (on: boolean) =>
    onChangeStart(
      on ? dayjs(date).subtract(1, 'day').format(DATE_FORMAT) : null
    );

  return (
    <View>
      {/* 오른쪽 '기간'을 체크하면 날짜 칸이 시작한 날 ~ 끝난 날로 바뀐다 */}
      <View className="mb-2 flex-row items-center justify-between">
        <Text weight="600" size={14} className="text-muted-foreground">
          {label}
        </Text>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: startDate !== null }}
          accessibilityLabel="기간으로 기록하기"
          hitSlop={10}
          onPress={() => togglePeriod(startDate === null)}
          className="flex-row items-center gap-1.5 active:opacity-60"
        >
          <View
            className={
              startDate
                ? 'h-[18px] w-[18px] items-center justify-center rounded-[5px] bg-primary'
                : 'h-[18px] w-[18px] rounded-[5px] border-[1.5px] border-muted-foreground'
            }
          >
            {startDate ? (
              <Icon
                as={Check}
                size={13}
                strokeWidth={3}
                className="text-primary-foreground"
              />
            ) : null}
          </View>
          <Text
            weight="600"
            size={14}
            className={startDate ? 'text-primary' : 'text-muted-foreground'}
          >
            기간
          </Text>
        </Pressable>
      </View>
      {startDate ? (
        // 기간: 시작한 날 ~ 끝난 날 · n일 (각 날짜를 누르면 달력)
        <View className="h-12 flex-row items-center rounded-xl border border-input bg-card px-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="시작한 날 고르기"
            hitSlop={6}
            onPress={() => setStartPickerOpen(true)}
            className="h-10 flex-1 items-center justify-center active:opacity-60"
          >
            <Text weight="600" size={15}>
              {rangeLabel(startDate)}
            </Text>
          </Pressable>
          <Text weight="600" size={15} className="text-muted-foreground">
            ~
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="끝난 날 고르기"
            hitSlop={6}
            onPress={() => setPickerOpen(true)}
            className="h-10 flex-1 items-center justify-center active:opacity-60"
          >
            <Text weight="600" size={15}>
              {rangeLabel(date)}
            </Text>
          </Pressable>
          <View className="rounded-full bg-background px-2.5 py-1">
            <Text weight="700" size={13} className="text-primary">
              {dayCount(startDate, date)}일
            </Text>
          </View>
        </View>
      ) : (
        <View className="h-12 flex-row items-center justify-between rounded-xl border border-input bg-card px-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="하루 전"
            hitSlop={6}
            onPress={() => moveDate(-1)}
            className="h-10 w-10 items-center justify-center"
          >
            <Icon as={ChevronLeft} size={20} />
          </Pressable>
          {/* 날짜를 누르면 달력이 열린다 (일 → 월 → 연으로 넓혀 고를 수 있다) */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="날짜 고르기"
            hitSlop={6}
            onPress={() => setPickerOpen(true)}
            className="h-10 flex-1 flex-row items-center justify-center gap-1.5 active:opacity-60"
          >
            <Icon
              as={CalendarDays}
              size={16}
              className="text-muted-foreground"
            />
            <Text weight="600" size={16}>
              {dayjs(date).format('YYYY년 M월 D일 (dd)')}
              {isToday ? ' · 오늘' : ''}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="하루 뒤"
            hitSlop={6}
            disabled={isToday}
            onPress={() => moveDate(1)}
            className="h-10 w-10 items-center justify-center"
          >
            <Icon
              as={ChevronRight}
              size={20}
              className={isToday ? 'text-muted' : 'text-foreground'}
            />
          </Pressable>
        </View>
      )}
      {hint ? (
        <Text variant="muted" size={12} className="mt-2">
          {hint}
        </Text>
      ) : null}
      <DatePickerSheet
        visible={pickerOpen}
        value={date}
        onChange={changeDate}
        onClose={() => setPickerOpen(false)}
      />
      <DatePickerSheet
        visible={startPickerOpen}
        value={startDate ?? date}
        onChange={onChangeStart}
        onClose={() => setStartPickerOpen(false)}
        maxDate={date}
      />
    </View>
  );
}
