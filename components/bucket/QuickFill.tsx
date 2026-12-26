import { router, useFocusEffect } from 'expo-router';
import { CalendarDays, MapPin, type LucideIcon } from 'lucide-react-native';
import { useCallback, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/atoms';
import { DatePickerSheet } from '@/components/bucket/DatePickerSheet';
import { type BucketItem, DEFAULT_GOAL_REMIND } from '@/lib/bucket/types';
import { todayKey } from '@/lib/date';
import { ensureReminderPermission } from '@/lib/reminders';
import { useBucketStore } from '@/store/useBucketStore';
import { usePlacePickStore } from '@/store/usePlacePickStore';

/** 목표 날짜는 먼 미래까지 고를 수 있다 */
const MAX_GOAL_DATE = '2099-12-31';

function FillButton({
  icon,
  label,
  detail,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  detail: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="flex-1 gap-2 rounded-2xl p-4 bg-accent active:opacity-70"
    >
      <Icon as={icon} size={20} className="text-primary" />
      <View className="gap-0.5">
        <Text weight="600" size={15}>
          {label}
        </Text>
        <Text variant="muted" size={12}>
          {detail}
        </Text>
      </View>
    </Pressable>
  );
}

/**
 * 아직 안 정한 날짜·장소를 수정 화면에 들어가지 않고 바로 넣는 버튼.
 * 정한 것은 아래 카드(목표 날짜, 지도에서 보기)로 보이므로 여기서는 사라진다.
 */
export function QuickFill({ item }: { item: BucketItem }) {
  const updateItem = useBucketStore((s) => s.updateItem);
  const takePicked = usePlacePickStore((s) => s.take);
  const [pickingDate, setPickingDate] = useState(false);
  // 여기서 장소 찾기를 열었을 때만 고른 장소를 받는다
  const searching = useRef(false);

  useFocusEffect(
    useCallback(() => {
      if (!searching.current) return;
      searching.current = false;
      const place = takePicked();
      if (place) updateItem(item.id, { place, location: place.address });
    }, [item.id, takePicked, updateItem])
  );

  const needsDate = !item.goal;
  const needsPlace = !item.place && !item.location;
  if (!needsDate && !needsPlace) return null;

  const saveDate = (date: string, until: string | null) => {
    updateItem(item.id, {
      goal: { date, until, remind: DEFAULT_GOAL_REMIND },
    });
    // 목표 날짜 알림이 기본으로 켜지므로 권한을 물어본다 (이미 있으면 그냥 넘어간다)
    void ensureReminderPermission(true).catch(() => {});
  };

  return (
    <View className="flex-row gap-3">
      {needsDate ? (
        <FillButton
          icon={CalendarDays}
          label="날짜 정하기"
          detail="다가오면 알려줘요"
          onPress={() => setPickingDate(true)}
        />
      ) : null}
      {needsPlace ? (
        <FillButton
          icon={MapPin}
          label="장소 넣기"
          detail="지도에서 바로 열어요"
          onPress={() => {
            searching.current = true;
            router.push({
              pathname: '/item/search-place',
              params: { q: item.kind === 'place' ? item.title : '' },
            });
          }}
        />
      ) : null}
      <DatePickerSheet
        visible={pickingDate}
        value={todayKey()}
        maxDate={MAX_GOAL_DATE}
        onChange={(date) => saveDate(date, null)}
        onRangeChange={saveDate}
        onClose={() => setPickingDate(false)}
      />
    </View>
  );
}
