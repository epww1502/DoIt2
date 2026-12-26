import dayjs, { type Dayjs } from 'dayjs';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Icon, Segmented, Text } from '@/components/atoms';
import {
  exactLunar,
  type LunarDate,
  leapMonthOf,
  lunarMonthDays,
  shiftLunarMonth,
  toLunar,
} from '@/lib/anniversary/lunar';
import { DATE_FORMAT } from '@/lib/date';
import { specialDatesBetween } from '@/lib/specialDays';
import { cn } from '@/lib/utils';
import { SheetPanel } from '@/components/atoms/SheetPanel';
import { usePrimaryColor, useSettingsStore } from '@/store/useSettingsStore';

import { SpecialDaysToggle } from './SpecialDaysToggle';

/** 일 → 월 → 연: 제목을 누를 때마다 한 단계 넓게 본다 */
type CalendarView = 'day' | 'month' | 'year';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
/** 연도 화면에 한 번에 보여줄 개수 (3열 × 4줄) */
const YEARS_PER_PAGE = 12;

type DatePickerSheetProps = {
  visible: boolean;
  /** YYYY-MM-DD */
  value: string;
  onChange: (value: string) => void;
  onClose: () => void;
  /** 이 날짜 이후는 고를 수 없다 (YYYY-MM-DD). 기본은 오늘 */
  maxDate?: string;
  /**
   * 주면 기간도 고를 수 있다: 한 번 누르면 하루, 다른 날을 한 번 더 누르면 그 사이.
   * 확인을 눌러야 반영되고, 하루만 골랐으면 end는 null
   */
  onRangeChange?: (start: string, end: string | null) => void;
  /** 기간으로 정해 둔 마지막 날 (onRangeChange와 함께) */
  rangeEnd?: string | null;
  /**
   * 주면 위에 양력/음력 고르기가 생긴다 (음력 생일). 날짜를 고르면 onChange 대신 이것을 부른다.
   * 음력으로 골라도 넘기는 날짜는 그날의 양력 날짜
   */
  onCalendarSelect?: (value: string, lunar: boolean) => void;
  /** 처음에 음력으로 보여줄지 (onCalendarSelect와 함께) */
  lunar?: boolean;
};

type LunarMonth = Omit<LunarDate, 'day'>;

/** 아래에서 올라오는 달력. 날짜를 고르면 닫힌다 (기간 고르기는 확인을 눌러야) */
export function DatePickerSheet({
  visible,
  value,
  onChange,
  onClose,
  maxDate,
  onRangeChange,
  rangeEnd,
  onCalendarSelect,
  lunar,
}: DatePickerSheetProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      {/* 열릴 때마다 새로 그려서 고른 날짜의 달에서 시작한다 */}
      {visible ? (
        <Calendar
          value={value}
          maxDate={maxDate}
          onClose={onClose}
          onSelect={(next, isLunar) => {
            if (onCalendarSelect) onCalendarSelect(next, isLunar);
            else onChange(next);
            onClose();
          }}
          lunarOption={!!onCalendarSelect}
          initialLunar={!!lunar}
          rangeEnd={rangeEnd}
          onRangeSelect={
            onRangeChange
              ? (start, end) => {
                  onRangeChange(start, end);
                  onClose();
                }
              : undefined
          }
        />
      ) : null}
    </Modal>
  );
}

type CalendarProps = {
  value: string;
  maxDate?: string;
  onSelect: (value: string, lunar: boolean) => void;
  lunarOption?: boolean;
  initialLunar?: boolean;
  onClose: () => void;
  rangeEnd?: string | null;
  onRangeSelect?: (start: string, end: string | null) => void;
};

/** '11월 17일 (화)' */
const dayLabel = (day: string) => dayjs(day).format('M월 D일 (dd)');

function Calendar({
  value,
  maxDate,
  onSelect,
  onClose,
  rangeEnd,
  onRangeSelect,
  lunarOption,
  initialLunar,
}: CalendarProps) {
  const insets = useSafeAreaInsets();
  const ranged = !!onRangeSelect;
  // 기간 고르기: 확인 전까지는 여기에만 (처음엔 정해 둔 날·기간을 보여준다)
  const [draft, setDraft] = useState<{ start: string; end: string | null }>({
    start: value,
    end: rangeEnd && rangeEnd > value ? rangeEnd : null,
  });
  // 열고 나서 처음 누르는 날은 항상 새로 시작 (정해 둔 날에 이어 붙지 않게)
  const [picking, setPicking] = useState(false);
  const pickRangeDay = (day: string) => {
    if (!picking || draft.end || day === draft.start) {
      setDraft({ start: day, end: null });
      setPicking(true);
      return;
    }
    setDraft(
      day < draft.start
        ? { start: day, end: draft.start }
        : { start: draft.start, end: day }
    );
  };
  const selected = dayjs(ranged ? draft.start : value);
  const max = dayjs(maxDate ?? dayjs().format(DATE_FORMAT)).endOf('day');

  const [view, setView] = useState<CalendarView>('day');
  /** 지금 보고 있는 달 (월 화면에서는 그 해, 연 화면에서는 그 연도가 들어 있는 묶음) */
  const [cursor, setCursor] = useState<Dayjs>(selected.startOf('month'));

  // 음력으로 볼 때: 지금 보고 있는 음력 달 (윤달도 한 달)
  const [isLunar, setIsLunar] = useState(!!initialLunar && !!toLunar(value));
  const born = toLunar(selected.format(DATE_FORMAT));
  const [lunarCursor, setLunarCursor] = useState<LunarMonth>(
    born
      ? { year: born.year, month: born.month, leap: born.leap }
      : { year: selected.year(), month: 1, leap: false }
  );
  const lunarStart = exactLunar({ ...lunarCursor, day: 1 });

  const yearPageStart =
    Math.floor(cursor.year() / YEARS_PER_PAGE) * YEARS_PER_PAGE;

  const title = isLunar
    ? view === 'day'
      ? `음력 ${lunarCursor.year}년 ${lunarCursor.leap ? '윤' : ''}${lunarCursor.month}월`
      : view === 'month'
        ? `음력 ${lunarCursor.year}년`
        : `${yearPageStart}년 ~ ${yearPageStart + YEARS_PER_PAGE - 1}년`
    : view === 'day'
      ? cursor.format('YYYY년 M월')
      : view === 'month'
        ? cursor.format('YYYY년')
        : `${yearPageStart}년 ~ ${yearPageStart + YEARS_PER_PAGE - 1}년`;

  const move = (dir: -1 | 1) => {
    if (isLunar && view === 'day') {
      setLunarCursor(shiftLunarMonth(lunarCursor, dir));
    } else if (isLunar && view === 'month') {
      setLunarCursor({ year: lunarCursor.year + dir, month: 1, leap: false });
      setCursor(cursor.add(dir, 'year'));
    } else if (view === 'day') setCursor(cursor.add(dir, 'month'));
    else if (view === 'month') setCursor(cursor.add(dir, 'year'));
    else setCursor(cursor.add(dir * YEARS_PER_PAGE, 'year'));
  };

  // 다음으로 넘어갈 칸이 전부 고를 수 없는 미래면 오른쪽 화살표를 막는다
  const lunarNext = exactLunar({
    ...(view === 'day'
      ? shiftLunarMonth(lunarCursor, 1)
      : { year: lunarCursor.year + 1, month: 1, leap: false }),
    day: 1,
  });
  const nextStart =
    isLunar && view !== 'year'
      ? lunarNext
        ? dayjs(lunarNext)
        : max.add(1, 'day')
      : view === 'day'
        ? cursor.add(1, 'month').startOf('month')
        : view === 'month'
          ? cursor.add(1, 'year').startOf('year')
          : dayjs(`${yearPageStart + YEARS_PER_PAGE}-01-01`);
  const canGoNext = !nextStart.isAfter(max);

  /** 양력 ↔ 음력: 보던 날짜가 들어 있는 달로 맞춘다 */
  const switchCalendar = (next: boolean) => {
    if (next === isLunar) return;
    // 고른 날이 보던 달 안에 있으면 그날로, 아니면 보던 달로
    const anchor = isLunar
      ? born &&
        born.year === lunarCursor.year &&
        born.month === lunarCursor.month &&
        born.leap === lunarCursor.leap
        ? selected
        : lunarStart
          ? dayjs(lunarStart)
          : selected
      : selected.isSame(cursor, 'month')
        ? selected
        : cursor.date(Math.min(15, cursor.daysInMonth()));
    if (next) {
      const l = toLunar(anchor.format(DATE_FORMAT));
      if (!l) return;
      setLunarCursor({ year: l.year, month: l.month, leap: l.leap });
    } else {
      setCursor(anchor.startOf('month'));
    }
    setView('day');
    setIsLunar(next);
  };

  const zoomOut = () => {
    if (view === 'day') setView('month');
    else if (view === 'month') {
      // 음력으로 보던 해의 묶음에서 시작한다
      if (isLunar) setCursor(cursor.year(lunarCursor.year));
      setView('year');
    }
  };

  return (
    <View className="flex-1 justify-end">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="달력 닫기"
        onPress={onClose}
        className="absolute inset-0 bg-black/40"
      />
      <SheetPanel onClose={onClose}>
        <View
          className="shrink gap-4 rounded-t-3xl bg-background px-5 pt-5"
          style={{ paddingBottom: insets.bottom + 12 }}
        >
          {lunarOption ? (
            <Segmented
              options={[
                { value: 'solar', label: '양력' },
                { value: 'lunar', label: '음력' },
              ]}
              value={isLunar ? 'lunar' : 'solar'}
              onChange={(v) => switchCalendar(v === 'lunar')}
            />
          ) : null}
          {/* 제목: 누르면 일 → 월 → 연으로 넓게 본다 */}
          <View className="flex-row items-center justify-between">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${title}, 눌러서 더 넓게 보기`}
              disabled={view === 'year'}
              onPress={zoomOut}
              hitSlop={8}
              className="flex-row items-center gap-1"
            >
              <Text weight="700" size={18}>
                {title}
              </Text>
              {view !== 'year' ? (
                <Icon
                  as={ChevronDown}
                  size={18}
                  className="text-muted-foreground"
                />
              ) : null}
            </Pressable>
            <View className="flex-row">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="이전"
                hitSlop={6}
                onPress={() => move(-1)}
                className="h-10 w-10 items-center justify-center"
              >
                <Icon as={ChevronLeft} size={22} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="다음"
                hitSlop={6}
                disabled={!canGoNext}
                onPress={() => move(1)}
                className="h-10 w-10 items-center justify-center"
              >
                <Icon
                  as={ChevronRight}
                  size={22}
                  className={canGoNext ? 'text-foreground' : 'text-muted'}
                />
              </Pressable>
            </View>
          </View>

          {isLunar && view === 'day' ? (
            <LunarDayGrid
              month={lunarCursor}
              selected={selected}
              max={max}
              onSelect={(d) => onSelect(d.format(DATE_FORMAT), true)}
            />
          ) : isLunar && view === 'month' ? (
            <CellGrid
              columns={3}
              cells={lunarMonths(lunarCursor.year).map((m) => {
                const start = exactLunar({ ...m, day: 1 });
                return {
                  key: `${m.month}${m.leap ? 'L' : ''}`,
                  label: `${m.leap ? '윤' : ''}${m.month}월`,
                  selected:
                    !!born &&
                    born.year === m.year &&
                    born.month === m.month &&
                    born.leap === m.leap,
                  disabled: !start || dayjs(start).isAfter(max),
                  onPress: () => {
                    setLunarCursor(m);
                    setView('day');
                  },
                };
              })}
            />
          ) : view === 'day' ? (
            <DayGrid
              month={cursor}
              selected={selected}
              end={ranged && draft.end ? dayjs(draft.end) : null}
              max={max}
              onSelect={(d) =>
                ranged
                  ? pickRangeDay(d.format(DATE_FORMAT))
                  : onSelect(d.format(DATE_FORMAT), false)
              }
            />
          ) : view === 'month' ? (
            <CellGrid
              columns={3}
              cells={Array.from({ length: 12 }, (_, m) => {
                const month = cursor.month(m).startOf('month');
                return {
                  key: String(m),
                  label: `${m + 1}월`,
                  selected: month.isSame(selected, 'month'),
                  disabled: month.isAfter(max),
                  onPress: () => {
                    setCursor(month);
                    setView('day');
                  },
                };
              })}
            />
          ) : (
            <CellGrid
              columns={3}
              cells={Array.from({ length: YEARS_PER_PAGE }, (_, i) => {
                const year = yearPageStart + i;
                return {
                  key: String(year),
                  label: `${year}`,
                  selected: year === (isLunar ? born?.year : selected.year()),
                  disabled: year > max.year(),
                  onPress: () => {
                    if (isLunar) {
                      setLunarCursor({ year, month: 1, leap: false });
                      setView('month');
                      return;
                    }
                    // 미래 달로 넘어가지 않게, 고른 해가 올해면 이번 달을 넘지 않는다
                    const next = cursor.year(year);
                    setCursor(next.isAfter(max) ? max.startOf('month') : next);
                    setView('month');
                  },
                };
              })}
            />
          )}

          {ranged ? (
            <View className="gap-3">
              <View className="items-center gap-0.5">
                <Text weight="600" size={15}>
                  {draft.end
                    ? `${dayLabel(draft.start)} ~ ${dayLabel(draft.end)} · ${
                        dayjs(draft.end).diff(dayjs(draft.start), 'day') + 1
                      }일`
                    : dayLabel(draft.start)}
                </Text>
                <Text variant="muted" size={12}>
                  {draft.end
                    ? '다른 날을 누르면 다시 골라요'
                    : '며칠 동안이면 마지막 날을 한 번 더 눌러요'}
                </Text>
              </View>
              <Button
                label="확인"
                size="md"
                onPress={() => onRangeSelect?.(draft.start, draft.end)}
              />
            </View>
          ) : (
            <Button
              label="오늘로"
              variant="outline"
              size="md"
              // 오늘이 고를 수 있는 마지막 날보다 뒤면 마지막 날로
              onPress={() =>
                onSelect(
                  dayjs().isAfter(max)
                    ? max.format(DATE_FORMAT)
                    : dayjs().format(DATE_FORMAT),
                  isLunar
                )
              }
            />
          )}
        </View>
      </SheetPanel>
    </View>
  );
}

type DayGridProps = {
  month: Dayjs;
  selected: Dayjs;
  /** 기간으로 골랐으면 마지막 날 (selected가 첫날) */
  end?: Dayjs | null;
  max: Dayjs;
  onSelect: (day: Dayjs) => void;
};

/** 기간 띠의 반 높이 (날짜 동그라미 반지름) */
const BAND_HALF = 20;

/** 한 달 달력 (일요일 시작, 6줄 고정이라 달마다 높이가 안 바뀐다) */
function DayGrid({ month, selected, end, max, onSelect }: DayGridProps) {
  const first = month.startOf('month');
  const start = first.subtract(first.day(), 'day');
  const days = Array.from({ length: 42 }, (_, i) => start.add(i, 'day'));
  const today = dayjs();
  const primary = usePrimaryColor();
  const showSpecial = useSettingsStore((s) => s.specialDays);
  // 이 달의 특별한 날 (설날·어버이날): 날짜 밑에 점, 달력 밑에 이름
  const specials = showSpecial
    ? specialDatesBetween(
        first.format(DATE_FORMAT),
        first.endOf('month').format(DATE_FORMAT)
      )
    : [];
  const titleOf = new Map(specials.map((s) => [s.date, s.title]));
  const startKey = selected.format(DATE_FORMAT);
  // 하루만 골랐으면 그날 하나짜리 기간으로 본다 (같은 둥근 블록으로 그린다)
  const endKey = end ? end.format(DATE_FORMAT) : startKey;
  /** 이 줄에서 고른 날이 들어가는 칸 (첫 칸~끝 칸). 없으면 null */
  const bandOfRow = (row: number) => {
    let from = -1;
    let to = -1;
    for (let col = 0; col < 7; col++) {
      const key = days[row * 7 + col].format(DATE_FORMAT);
      if (key >= startKey && key <= endKey) {
        if (from < 0) from = col;
        to = col;
      }
    }
    return from < 0 ? null : { from, to };
  };

  return (
    <View className="gap-1">
      <SpecialDaysToggle />
      <View className="flex-row">
        {WEEKDAYS.map((w, i) => (
          <Text
            key={w}
            size={12}
            className={cn(
              'flex-1 text-center text-muted-foreground',
              i === 0 && 'text-destructive'
            )}
          >
            {w}
          </Text>
        ))}
      </View>
      {Array.from({ length: 6 }, (_, row) => {
        const band = bandOfRow(row);
        return (
          <View key={row} className="flex-row">
            {/* 기간은 '같이 갈 날'처럼 줄마다 진한 띠 한 조각으로 (칸마다 그리면 사이에 실선이 보인다) */}
            {band ? (
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  top: 2,
                  height: BAND_HALF * 2,
                  left: `${((band.from + 0.5) / 7) * 100}%`,
                  right: `${((6 - band.to + 0.5) / 7) * 100}%`,
                  marginLeft: -BAND_HALF,
                  marginRight: -BAND_HALF,
                  borderRadius: BAND_HALF,
                  backgroundColor: primary,
                }}
              />
            ) : null}
            {days.slice(row * 7, row * 7 + 7).map((d) => {
              const inMonth = d.month() === month.month();
              const disabled = d.isAfter(max);
              const key = d.format(DATE_FORMAT);
              // 기간이면 그 사이 날도 모두 고른 날
              const isSelected = key >= startKey && key <= endKey;
              const isToday = d.isSame(today, 'day');
              return (
                <Pressable
                  key={d.format(DATE_FORMAT)}
                  accessibilityRole="button"
                  accessibilityLabel={[
                    d.format('YYYY년 M월 D일'),
                    titleOf.get(key),
                  ]
                    .filter(Boolean)
                    .join(', ')}
                  accessibilityState={{ selected: isSelected, disabled }}
                  disabled={disabled}
                  onPress={() => onSelect(d)}
                  className="h-11 flex-1 items-center justify-center"
                >
                  <View
                    className={cn(
                      'h-10 w-10 items-center justify-center rounded-full',
                      // 고른 날의 색은 뒤의 블록이 칠한다
                      !isSelected && isToday && 'border border-primary'
                    )}
                  >
                    <Text
                      size={15}
                      weight={isSelected ? '700' : '400'}
                      className={cn(
                        isSelected
                          ? 'text-primary-foreground'
                          : disabled || !inMonth
                            ? 'text-muted'
                            : 'text-foreground'
                      )}
                    >
                      {d.date()}
                    </Text>
                    {titleOf.has(key) ? (
                      <View
                        className={cn(
                          'absolute bottom-1 h-1 w-1 rounded-full',
                          isSelected ? 'bg-primary-foreground' : 'bg-primary'
                        )}
                      />
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        );
      })}
      {/* 특별한 날이 없는 달에도 자리는 둬서 달을 넘길 때 높이가 안 바뀐다 */}
      <Text
        size={12}
        numberOfLines={1}
        className="text-center text-muted-foreground"
      >
        {specials
          .map((s) => `${dayjs(s.date).date()}일 ${s.title}`)
          .join(' · ') || ' '}
      </Text>
    </View>
  );
}

/** 그해의 음력 달 (윤달이 있으면 그 달 바로 뒤에) */
function lunarMonths(year: number): LunarMonth[] {
  const leap = leapMonthOf(year);
  return Array.from({ length: 12 }, (_, i) => i + 1).flatMap((month) =>
    month === leap
      ? [
          { year, month, leap: false },
          { year, month, leap: true },
        ]
      : [{ year, month, leap: false }]
  );
}

/**
 * 음력 한 달. 칸 자리와 요일은 그날의 실제(양력) 요일이고, 숫자만 음력 날짜다.
 * 양력 달력과 같은 모양 (6줄 고정)
 */
function LunarDayGrid({
  month,
  selected,
  max,
  onSelect,
}: {
  month: LunarMonth;
  selected: Dayjs;
  max: Dayjs;
  onSelect: (day: Dayjs) => void;
}) {
  const count = lunarMonthDays(month);
  const firstKey = exactLunar({ ...month, day: 1 });
  const first = firstKey ? dayjs(firstKey) : null;
  const today = dayjs();
  const lead = first ? first.day() : 0;
  const cells = Array.from({ length: 42 }, (_, i) => {
    const n = i - lead + 1;
    return first && n >= 1 && n <= count
      ? { n, day: first.add(n - 1, 'day') }
      : null;
  });
  return (
    <View className="gap-1">
      <View className="flex-row">
        {WEEKDAYS.map((w, i) => (
          <Text
            key={w}
            size={12}
            className={cn(
              'flex-1 text-center text-muted-foreground',
              i === 0 && 'text-destructive'
            )}
          >
            {w}
          </Text>
        ))}
      </View>
      {Array.from({ length: 6 }, (_, row) => (
        <View key={row} className="flex-row">
          {cells.slice(row * 7, row * 7 + 7).map((c, col) => {
            if (!c) return <View key={col} className="h-11 flex-1" />;
            const disabled = c.day.isAfter(max);
            const isSelected = c.day.isSame(selected, 'day');
            const isToday = c.day.isSame(today, 'day');
            return (
              <Pressable
                key={col}
                accessibilityRole="button"
                accessibilityLabel={`음력 ${month.leap ? '윤' : ''}${month.month}월 ${c.n}일, 양력 ${c.day.format('M월 D일')}`}
                accessibilityState={{ selected: isSelected, disabled }}
                disabled={disabled}
                onPress={() => onSelect(c.day)}
                className="h-11 flex-1 items-center justify-center"
              >
                <View
                  className={cn(
                    'h-10 w-10 items-center justify-center rounded-full',
                    isSelected
                      ? 'bg-primary'
                      : isToday && 'border border-primary'
                  )}
                >
                  <Text
                    size={15}
                    weight={isSelected ? '700' : '400'}
                    className={cn(
                      isSelected
                        ? 'text-primary-foreground'
                        : disabled
                          ? 'text-muted'
                          : 'text-foreground'
                    )}
                  >
                    {c.n}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

type Cell = {
  key: string;
  label: string;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
};

/** 월·연도 고르기용 격자 */
function CellGrid({ cells, columns }: { cells: Cell[]; columns: number }) {
  const rows = Array.from(
    { length: Math.ceil(cells.length / columns) },
    (_, r) => cells.slice(r * columns, r * columns + columns)
  );
  return (
    <View className="gap-2">
      {rows.map((row, r) => (
        <View key={r} className="flex-row gap-2">
          {row.map((c) => (
            <Pressable
              key={c.key}
              accessibilityRole="button"
              accessibilityState={{
                selected: c.selected,
                disabled: c.disabled,
              }}
              disabled={c.disabled}
              onPress={c.onPress}
              className={cn(
                'h-14 flex-1 items-center justify-center rounded-xl',
                c.selected ? 'bg-primary' : 'bg-accent'
              )}
            >
              <Text
                size={15}
                weight={c.selected ? '700' : '500'}
                className={cn(
                  c.selected
                    ? 'text-primary-foreground'
                    : c.disabled
                      ? 'text-muted'
                      : 'text-foreground'
                )}
              >
                {c.label}
              </Text>
            </Pressable>
          ))}
        </View>
      ))}
    </View>
  );
}
