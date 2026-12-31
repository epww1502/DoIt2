import dayjs from 'dayjs';
import { CalendarDays } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Icon, Text } from '@/components/atoms';
import { SheetModal } from '@/components/atoms/SheetModal';
import { SheetPanel } from '@/components/atoms/SheetPanel';
import { weatherIcon } from '@/constants/weatherIcon';
import { quickDays } from '@/lib/bucket/afterPlan';
import type { BucketItem } from '@/lib/bucket/types';
import { todayKey } from '@/lib/date';
import { fetchForecast, type DayWeather } from '@/lib/forecast';

import { Calendar } from './DatePickerSheet';

/** 목표 날짜는 먼 미래까지 고를 수 있다 */
const MAX_GOAL_DATE = '2099-12-31';

type QuickDateSheetProps = {
  visible: boolean;
  item: Pick<BucketItem, 'title' | 'place'> | null;
  title?: string;
  onPick: (date: string, until: string | null) => void;
  onClose: () => void;
  /** 맨 아래 글자 버튼 (날짜 없이 두기, 같이 고르기) */
  extra?: { label: string; onPress: () => void };
};

/** 날짜 정하기: 가까운 주말은 한 번에 고르고, 다른 날은 달력에서 고른다 */
export function QuickDateSheet({
  visible,
  item,
  onClose,
  ...rest
}: QuickDateSheetProps) {
  return (
    <SheetModal visible={visible} onRequestClose={onClose}>
      {/* 열릴 때마다 새로 그려서 늘 주말 고르기부터 시작한다 */}
      {visible && item ? (
        <Panel item={item} onClose={onClose} {...rest} />
      ) : null}
    </SheetModal>
  );
}

function Panel({
  item,
  title = '언제 할까요?',
  onPick,
  onClose,
  extra,
}: Omit<QuickDateSheetProps, 'visible' | 'item'> & {
  item: NonNullable<QuickDateSheetProps['item']>;
}) {
  const insets = useSafeAreaInsets();
  // 달력을 다른 창으로 띄우면 아이폰에서 안 뜰 수 있어서 이 창 안에서 바꿔 보여 준다
  const [calendar, setCalendar] = useState(false);
  const [today] = useState(todayKey);
  const [days] = useState(() => quickDays(today));
  const weather = useDaysWeather(
    item.place,
    days[0].date,
    days[days.length - 1].date
  );

  const pick = (date: string, until: string | null) => {
    onPick(date, until);
    onClose();
  };

  if (calendar) {
    return (
      <Calendar
        value={today}
        maxDate={MAX_GOAL_DATE}
        lunarOption={false}
        initialLunar={false}
        onSelect={(date) => pick(date, null)}
        onRangeSelect={pick}
        onClose={onClose}
      />
    );
  }

  return (
    <View className="flex-1 justify-end">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="닫기"
        onPress={onClose}
        className="absolute inset-0 bg-black/40"
      />
      <SheetPanel onClose={onClose}>
        <View
          className="gap-4 rounded-t-3xl bg-background px-5 pt-7"
          style={{ paddingBottom: insets.bottom + 12 }}
        >
          <View className="gap-1">
            <Text weight="700" size={20}>
              {title}
            </Text>
            <Text variant="muted" size={13} numberOfLines={1}>
              {item.title}
            </Text>
          </View>
          <View className="gap-2.5">
            {[days.slice(0, 2), days.slice(2)].map((row, i) => (
              <View key={i} className="flex-row gap-2.5">
                {row.map((day) => (
                  <DayButton
                    key={day.date}
                    label={day.label}
                    detail={dayjs(day.date).format('M월 D일')}
                    weather={weather.find((w) => w.date === day.date)}
                    onPress={() => pick(day.date, null)}
                  />
                ))}
                {i === 1 ? (
                  <DayButton
                    label="다른 날"
                    detail="달력에서 고르기"
                    calendar
                    onPress={() => setCalendar(true)}
                  />
                ) : null}
              </View>
            ))}
          </View>
          {extra ? (
            <Button
              label={extra.label}
              variant="ghost"
              size="md"
              onPress={extra.onPress}
            />
          ) : null}
        </View>
      </SheetPanel>
    </View>
  );
}

function DayButton({
  label,
  detail,
  weather,
  calendar,
  onPress,
}: {
  label: string;
  detail: string;
  weather?: DayWeather;
  calendar?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[label, detail, weather?.label]
        .filter(Boolean)
        .join(', ')}
      onPress={onPress}
      className="min-h-[72px] flex-1 justify-center gap-1 rounded-2xl border border-border bg-card px-4 py-3 active:opacity-70"
    >
      <Text weight="600" size={16}>
        {label}
      </Text>
      <View className="flex-row items-center gap-1.5">
        {calendar ? (
          <Icon as={CalendarDays} size={14} className="text-primary" />
        ) : null}
        <Text variant="muted" size={13}>
          {detail}
        </Text>
      </View>
      {weather ? (
        <View className="flex-row items-center gap-1.5">
          <Icon
            as={weatherIcon(weather.emoji)}
            size={14}
            className="text-primary"
          />
          <Text
            weight="600"
            size={13}
            numberOfLines={1}
            className="shrink text-primary"
          >
            {`${weather.label} ${weather.max}°`}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/** 장소가 있으면 그 며칠의 예보. 없거나 못 받으면 빈 목록 (날씨는 덤이라 알리지 않는다) */
function useDaysWeather(place: BucketItem['place'], from: string, to: string) {
  const [weather, setWeather] = useState<DayWeather[]>([]);
  const lat = place?.latitude;
  const lng = place?.longitude;
  useEffect(() => {
    if (lat === undefined || lng === undefined) return;
    let alive = true;
    fetchForecast(lat, lng, from, to)
      .then((days) => {
        if (alive) setWeather(days);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [lat, lng, from, to]);
  return weather;
}
