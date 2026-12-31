import dayjs from 'dayjs';
import {
  ChevronRight,
  Cloud,
  CloudRain,
  Snowflake,
  Sun,
  type LucideIcon,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import {
  Easing,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Icon, Text } from '@/components/atoms';
import { Confetti, CONFETTI_MS } from '@/components/atoms/Confetti';
import { ItemIcon } from '@/components/bucket/ItemIcon';
import { FaceStack, type FacePerson } from '@/components/space/Faces';
import { SOFT_SHADOW } from '@/constants/shadow';
import type { BucketItem } from '@/lib/bucket/types';
import { dayName, type Weekend, weekendMeta } from '@/lib/bucket/weekend';
import type { DayWeather } from '@/lib/forecast';
import { hapticSelect, hapticSuccess } from '@/lib/haptics';
import { cn } from '@/lib/utils';

export type WeekendChoice = {
  item: BucketItem;
  /** 이것을 고른 사람들 (혼자면 비어 있다) */
  people: FacePerson[];
  title: string;
};

function weatherIcon(w: DayWeather): LucideIcon {
  if (w.label === '눈') return Snowflake;
  if ((w.rain ?? 0) >= 60) return CloudRain;
  return w.clear ? Sun : Cloud;
}

/** 겹친 것(또는 혼자 고른 것)을 보여 주고 어느 날 갈지 정한다 */
export function WeekendResult({
  weekend,
  choices,
  weather,
  celebrate,
  onDecide,
  onRest,
}: {
  weekend: Weekend;
  /** 많이 고른 순. 하나 이상 */
  choices: WeekendChoice[];
  weather: Record<string, DayWeather[]>;
  celebrate: boolean;
  onDecide: (item: BucketItem, day: string) => void;
  onRest: () => void;
}) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const burst = useSharedValue(0);
  const [itemId, setItemId] = useState<string | null>(null);
  const [day, setDay] = useState(weekend.days[0]);
  const choice = choices.find((c) => c.item.id === itemId) ?? choices[0];
  const rest = choices.filter((c) => c !== choice);
  const { item, people } = choice;

  useEffect(() => {
    if (!celebrate) return;
    hapticSuccess();
    if (reduced) return;
    burst.value = withDelay(
      250,
      withTiming(1, { duration: CONFETTI_MS, easing: Easing.linear })
    );
  }, [celebrate, reduced, burst]);

  return (
    <View className="flex-1">
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerClassName="gap-6 px-5 pb-6 pt-1"
      >
        <View className="items-center gap-3">
          {people.length > 0 ? <FaceStack people={people} size={52} /> : null}
          <Text weight="700" size={24} accessibilityRole="header">
            {choice.title}
          </Text>
        </View>
        <View
          className="items-center gap-3 rounded-3xl border border-border bg-card px-5 py-6"
          style={SOFT_SHADOW}
        >
          <ItemIcon item={item} size={64} iconSize={30} bare />
          <View className="items-center gap-1.5">
            <Text weight="700" size={22} className="text-center">
              {item.title}
            </Text>
            <Text variant="muted" size={14} className="text-center">
              {weekendMeta(item)}
            </Text>
          </View>
        </View>
        {rest.length > 0 ? (
          <View className="gap-2">
            <Text weight="600" size={15}>
              이것도 겹쳤어요
            </Text>
            {rest.map((c) => (
              <Pressable
                key={c.item.id}
                accessibilityRole="button"
                accessibilityLabel={`${c.item.title}로 바꾸기`}
                onPress={() => {
                  hapticSelect();
                  setItemId(c.item.id);
                }}
                className="flex-row items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 active:opacity-70"
              >
                <ItemIcon item={c.item} size={32} bare />
                <Text
                  weight="600"
                  size={15}
                  numberOfLines={1}
                  className="flex-1"
                >
                  {c.item.title}
                </Text>
                <Icon
                  as={ChevronRight}
                  size={16}
                  className="text-muted-foreground"
                />
              </Pressable>
            ))}
          </View>
        ) : null}
        <View className="gap-3">
          <Text weight="600" size={16}>
            언제 갈까요?
          </Text>
          <View className="flex-row gap-3" accessibilityRole="radiogroup">
            {weekend.days.map((d) => (
              <DayCard
                key={d}
                day={d}
                weather={weather[item.id]?.find((w) => w.date === d)}
                selected={d === day}
                onPress={() => {
                  hapticSelect();
                  setDay(d);
                }}
              />
            ))}
          </View>
        </View>
      </ScrollView>
      <View
        className="gap-1 px-5 pt-2"
        style={{ paddingBottom: insets.bottom + 8 }}
      >
        <Button
          label={`${dayName(day)}로 정하기`}
          onPress={() => onDecide(item, day)}
        />
        <Button
          variant="ghost"
          size="md"
          label="이번 주말은 쉴래요"
          onPress={onRest}
        />
      </View>
      {celebrate && !reduced ? (
        <View
          pointerEvents="none"
          className="absolute inset-0 overflow-hidden"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Confetti burst={burst} top={110} />
        </View>
      ) : null}
    </View>
  );
}

function DayCard({
  day,
  weather,
  selected,
  onPress,
}: {
  day: string;
  weather?: DayWeather;
  selected: boolean;
  onPress: () => void;
}) {
  const tone = selected ? 'text-primary' : 'text-muted-foreground';
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      className={cn(
        'flex-1 items-center gap-1 rounded-3xl active:opacity-80',
        selected
          ? 'border-2 border-primary bg-background p-[15px]'
          : 'border border-border bg-card p-4'
      )}
    >
      <Text weight="600" size={17}>
        {dayName(day)}
      </Text>
      <Text variant="muted" size={13}>
        {dayjs(day).format('M월 D일')}
      </Text>
      {weather ? (
        <View className="flex-row items-center gap-1.5 pt-1">
          <Icon as={weatherIcon(weather)} size={16} className={tone} />
          <Text weight="600" size={13} className={tone}>
            {weather.label} {weather.max}°
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}
