import dayjs from 'dayjs';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';

import { Icon, Text } from '@/components/atoms';
import { daysBetween, voteDayLabel } from '@/lib/bucket/dateVotes';
import { DATE_FORMAT, todayKey } from '@/lib/date';
import { hapticSelect } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { usePrimaryColor } from '@/store/useSettingsStore';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
/** 날짜 동그라미(h-9 = 36)의 반지름. 이어진 날은 이 높이의 띠로 묶는다 */
const BAND_HALF = 18;
/** 몇 달 뒤까지 고를 수 있는지 */
const MAX_MONTHS_AHEAD = 6;
/** 달력 한 주 줄 높이(h-12 = 48) + 줄 사이 간격(gap-1 = 4) */
const ROW_PITCH = 52;
const NO_STYLE = {};
/** 꾹 누르고 있어야 끌어서 고르기가 시작된다 (그냥 끌면 화면 스크롤) */
const DRAG_HOLD_MS = 250;

type Props = {
  /** 내가 되는 날 (고르는 중인 것까지) */
  mine: ReadonlySet<string>;
  /** 그 날 되는 다른 사람 수 */
  othersOn: (day: string) => number;
  memberCount: number;
  /** 처음 보여줄 달의 날 (YYYY-MM-DD) */
  startDay: string;
  /** 날들을 넣거나 뺀다 */
  onChange: (days: string[], on: boolean) => void;
  /** 끌어서 고르는 동안 true (바깥 화면 스크롤을 멈추려고) */
  onDraggingChange?: (dragging: boolean) => void;
};

/** 되는 날 고르는 달력: 누르면 하루, 꾹 누른 채 끌면 기간. 진한 칸은 나, 연한 칸은 다른 사람 */
export function VoteCalendar({
  mine,
  othersOn,
  memberCount,
  startDay,
  onChange,
  onDraggingChange,
}: Props) {
  const primary = usePrimaryColor();
  const tint = `${primary}33`;
  const today = todayKey();
  const isAll = (n: number) => memberCount >= 2 && n >= memberCount;
  // 달을 직접 바꾸기 전엔 null (고른 날이 늦게 와도 그 달부터 보이게)
  const [monthPref, setMonth] = useState<dayjs.Dayjs | null>(null);
  // 이 달 1일이 있는 주부터 말일이 있는 주까지
  const month = monthPref ?? dayjs(startDay).startOf('month');
  const first = month.startOf('month');
  const lead = first.day();
  const weeks = Math.ceil((lead + first.daysInMonth()) / 7);
  const thisMonth = dayjs().startOf('month');
  // 꾹 누른 채 끌어서 기간 고르기: 처음 누른 날이 안 고른 날이면 넣고, 고른 날이면 뺀다
  const [gridWidth, setGridWidth] = useState(0);
  const [drag, setDrag] = useState<{
    from: string;
    to: string;
    on: boolean;
  } | null>(null);
  // 제스처 콜백(나중에 불림)에서 지금 끄는 기간을 읽으려고 따로 들고 있는 값
  const dragNow = useSharedValue<typeof drag>(null);
  const isMineOn = (day: string) => mine.has(day);
  /** 달력 안 손가락 위치의 날 (빈칸·지난 날이면 null) */
  const dayAt = (x: number, y: number) => {
    if (gridWidth <= 0) return null;
    const col = Math.floor(x / (gridWidth / 7));
    const row = Math.floor(y / ROW_PITCH);
    if (col < 0 || col > 6 || row < 0 || row >= weeks) return null;
    const n = row * 7 + col - lead + 1;
    if (n < 1 || n > first.daysInMonth()) return null;
    const day = first.date(n).format(DATE_FORMAT);
    return day < today ? null : day;
  };
  const setDragBoth = (next: typeof drag) => {
    dragNow.set(next);
    setDrag(next);
  };
  const pan = Gesture.Pan()
    .runOnJS(true)
    .activateAfterLongPress(DRAG_HOLD_MS)
    .onStart((e) => {
      const day = dayAt(e.x, e.y);
      if (!day) return;
      hapticSelect();
      onDraggingChange?.(true);
      setDragBoth({ from: day, to: day, on: !isMineOn(day) });
    })
    .onUpdate((e) => {
      const current = dragNow.get();
      const day = dayAt(e.x, e.y);
      if (!current || !day || day === current.to) return;
      hapticSelect();
      setDragBoth({ ...current, to: day });
    })
    .onFinalize(() => {
      const current = dragNow.get();
      if (!current) return;
      setDragBoth(null);
      onDraggingChange?.(false);
      onChange(daysBetween(current.from, current.to, today), current.on);
    });
  const inDrag = (day: string) => {
    if (!drag || day < today) return false;
    const [a, b] =
      drag.from <= drag.to ? [drag.from, drag.to] : [drag.to, drag.from];
    return day >= a && day <= b;
  };
  /** 한 주 줄에서 같은 색으로 이어진 칸 묶음 (열 번호 from~to) */
  const bandsOfRow = (row: number) => {
    const bands: { from: number; to: number; fill: 'mine' | 'others' }[] = [];
    for (let col = 0; col < 7; col++) {
      const fill = fillOf(row * 7 + col - lead + 1);
      const last = bands[bands.length - 1];
      if (!fill) continue;
      if (last && last.fill === fill && last.to === col - 1) last.to = col;
      else bands.push({ from: col, to: col, fill });
    }
    return bands;
  };
  /** 그 날 칸을 어떻게 칠하는지: 내가 되는 날(진하게), 다른 사람만 되는 날(연하게) */
  const fillOf = (n: number): 'mine' | 'others' | null => {
    if (n < 1 || n > first.daysInMonth()) return null;
    const day = first.date(n).format(DATE_FORMAT);
    if (day < today) return null;
    if (isMineShown(day)) return 'mine';
    return othersOn(day) > 0 ? 'others' : null;
  };
  /** 지금 보여줄 내 선택 (끄는 중이면 그 기간은 넣을지/뺄지 미리) */
  const isMineShown = (day: string) => (inDrag(day) ? drag!.on : isMineOn(day));
  /** 날 누르기: 그 하루만 넣거나 뺀다 (기간 안의 날이면 그 날만 빠지고 나머지 블록은 그대로) */
  const pressDay = (day: string) => {
    hapticSelect();
    onChange([day], !isMineOn(day));
  };

  const canPrev = month.isAfter(thisMonth, 'month');
  const canNext = month.isBefore(
    thisMonth.add(MAX_MONTHS_AHEAD, 'month'),
    'month'
  );

  return (
    <View className="gap-3">
      <View className="flex-row items-center justify-between">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="이전 달"
          disabled={!canPrev}
          hitSlop={8}
          onPress={() => setMonth(month.subtract(1, 'month'))}
          className={cn('p-1 active:opacity-60', !canPrev && 'opacity-30')}
        >
          <Icon as={ChevronLeft} size={20} className="text-foreground" />
        </Pressable>
        <Text weight="700" size={15}>
          {month.format('YYYY년 M월')}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="다음 달"
          disabled={!canNext}
          hitSlop={8}
          onPress={() => setMonth(month.add(1, 'month'))}
          className={cn('p-1 active:opacity-60', !canNext && 'opacity-30')}
        >
          <Icon as={ChevronRight} size={20} className="text-foreground" />
        </Pressable>
      </View>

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
        <GestureHandlerRootView style={NO_STYLE}>
          <GestureDetector gesture={pan}>
            <View
              className="gap-1"
              onLayout={(e) => setGridWidth(e.nativeEvent.layout.width)}
            >
              {Array.from({ length: weeks }, (_, row) => (
                <View key={row} className="flex-row">
                  {/* 같은 색으로 이어진 날은 주마다 띠 한 조각으로 그린다 (칸마다 그리면 사이에 실선이 생긴다) */}
                  {bandsOfRow(row).map((b) => (
                    <View
                      key={b.from}
                      pointerEvents="none"
                      className="absolute top-0 h-9"
                      style={{
                        left: `${((b.from + 0.5) / 7) * 100}%`,
                        right: `${((6 - b.to + 0.5) / 7) * 100}%`,
                        marginLeft: -BAND_HALF,
                        marginRight: -BAND_HALF,
                        borderRadius: BAND_HALF,
                        backgroundColor: b.fill === 'mine' ? primary : tint,
                      }}
                    />
                  ))}
                  {Array.from({ length: 7 }, (_, col) => {
                    const n = row * 7 + col - lead + 1;
                    if (n < 1 || n > first.daysInMonth()) {
                      return <View key={col} className="h-12 flex-1" />;
                    }
                    const day = first.date(n).format(DATE_FORMAT);
                    const past = day < today;
                    const fill = fillOf(n);
                    const isMine = fill === 'mine';
                    const count = othersOn(day) + (isMine ? 1 : 0);
                    const all = isAll(count);
                    return (
                      <Pressable
                        key={col}
                        accessibilityRole="button"
                        accessibilityLabel={`${voteDayLabel(day)}${count ? `, ${count}명 돼요` : ''}`}
                        accessibilityState={{
                          selected: isMine,
                          disabled: past,
                        }}
                        disabled={past}
                        onPress={() => pressDay(day)}
                        className="h-12 flex-1 items-center"
                      >
                        <View
                          className={cn(
                            'h-9 w-9 items-center justify-center rounded-full',
                            day === today && !fill && 'border border-primary'
                          )}
                        >
                          <Text
                            size={14}
                            weight={count > 0 ? '700' : '400'}
                            className={cn(
                              isMine
                                ? 'text-primary-foreground'
                                : past
                                  ? 'text-muted'
                                  : count > 0
                                    ? 'text-primary'
                                    : 'text-foreground'
                            )}
                          >
                            {n}
                          </Text>
                        </View>
                        {count > 0 ? (
                          <Text
                            size={10}
                            weight="700"
                            className={
                              all ? 'text-primary' : 'text-muted-foreground'
                            }
                          >
                            {all ? '모두' : `${count}명`}
                          </Text>
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>
          </GestureDetector>
        </GestureHandlerRootView>
      </View>
    </View>
  );
}
