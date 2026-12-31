import dayjs from 'dayjs';
import { ListPlus, RefreshCw, type LucideIcon } from 'lucide-react-native';
import { type ComponentRef, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Icon, Text } from '@/components/atoms';
import { FaceStack, type FacePerson } from '@/components/space/Faces';
import type { BucketItem } from '@/lib/bucket/types';
import {
  dayName,
  type Weekend,
  type WeekendReason,
  weekendPool,
} from '@/lib/bucket/weekend';
import { hapticSelect } from '@/lib/haptics';

import { AddOwnSheet } from './AddOwnSheet';
import { CandidateCard } from './CandidateCard';

type WeekendPickProps = {
  weekend: Weekend;
  candidates: BucketItem[];
  reasonOf: (item: BucketItem) => WeekendReason | null;
  selected: ReadonlySet<string>;
  onToggle: (item: BucketItem) => void;
  /** 이 공간의 모든 항목 (목록에서 골라 넣을 때) */
  items: BucketItem[];
  /** 앞 차례에 나온 것까지. '다른 것 보기'에서 빼고 센다 */
  seen: string[];
  onMore: () => Promise<unknown>;
  onAddOwn: (item: BucketItem) => Promise<unknown>;
  /** 함께 고르는지 (혼자면 하나만 고른다) */
  shared: boolean;
  /** 버튼 위 한마디와 얼굴 */
  note?: string | null;
  faces?: FacePerson[];
  button: { label: string; disabled: boolean; onPress: () => void };
};

/** '1월 2일 토요일 · 3일 일요일' (일요일이면 일요일만) */
function daysText(days: string[]) {
  return days
    .map((day, i) => {
      const sameMonth = i > 0 && day.slice(0, 7) === days[0].slice(0, 7);
      return `${dayjs(day).format(sameMonth ? 'D일' : 'M월 D일')} ${dayName(day)}`;
    })
    .join(' · ');
}

/** 후보를 보고 하고 싶은 것을 고르는 화면 */
export function WeekendPick({
  weekend,
  candidates,
  reasonOf,
  selected,
  onToggle,
  items,
  seen,
  onMore,
  onAddOwn,
  shared,
  note,
  faces = [],
  button,
}: WeekendPickProps) {
  const insets = useSafeAreaInsets();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  /** 후보를 더한 뒤 늘어난 만큼 아래로 내려 새 것을 보여 준다 */
  const follow = useRef(false);

  const shown = new Set(candidates.map((it) => it.id));
  const pool = weekendPool(items, weekend.saturday);
  const own = pool.filter((it) => !shown.has(it.id));
  const known = new Set(seen);
  const more = pool.some((it) => !known.has(it.id));

  const grow = async (run: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    follow.current = true;
    try {
      await run();
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="flex-1">
      <ScrollView
        ref={scroll}
        showsVerticalScrollIndicator={false}
        contentContainerClassName="gap-3 px-5 pb-6"
        onContentSizeChange={() => {
          if (!follow.current) return;
          follow.current = false;
          scroll.current?.scrollToEnd({ animated: true });
        }}
      >
        <View className="gap-1.5 pb-2 pt-1">
          <Text weight="700" size={26} accessibilityRole="header">
            이번 주말 뭐 할까요?
          </Text>
          <Text variant="muted" size={14}>
            {daysText(weekend.days)}
            {'\n'}
            {shared
              ? '하고 싶은 걸 모두 눌러 주세요'
              : '하고 싶은 걸 하나 눌러 주세요'}
          </Text>
        </View>
        {candidates.map((it) => (
          <CandidateCard
            key={it.id}
            item={it}
            reason={reasonOf(it)}
            selected={selected.has(it.id)}
            onPress={() => {
              hapticSelect();
              onToggle(it);
            }}
          />
        ))}
        {more || own.length > 0 ? (
          <View className="flex-row justify-center gap-2 pt-1">
            {more ? (
              <TextButton
                icon={RefreshCw}
                label="다른 것 보기"
                disabled={busy}
                onPress={() => void grow(onMore)}
              />
            ) : null}
            {own.length > 0 ? (
              <TextButton
                icon={ListPlus}
                label="골라 넣기"
                disabled={busy}
                onPress={() => setAdding(true)}
              />
            ) : null}
          </View>
        ) : null}
      </ScrollView>
      <View
        className="gap-4 px-5 pt-2"
        style={{ paddingBottom: insets.bottom + 16 }}
      >
        {note ? (
          <View
            className="flex-row items-center justify-center gap-2"
            accessibilityLiveRegion="polite"
          >
            {faces.length > 0 ? <FaceStack people={faces} size={22} /> : null}
            <Text variant="muted" size={13} className="shrink">
              {note}
            </Text>
          </View>
        ) : null}
        <Button
          label={button.label}
          disabled={button.disabled}
          onPress={button.onPress}
        />
      </View>
      <AddOwnSheet
        visible={adding}
        items={own}
        shared={shared}
        onClose={() => setAdding(false)}
        onAdd={(it) => {
          setAdding(false);
          void grow(() => onAddOwn(it));
        }}
      />
    </View>
  );
}

function TextButton({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      className="h-11 flex-row items-center gap-2 rounded-full px-4 active:bg-accent"
    >
      <Icon as={icon} size={16} className="text-primary" />
      <Text weight="600" size={14} className="text-primary">
        {label}
      </Text>
    </Pressable>
  );
}
