import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button, Text } from '@/components/atoms';
import { DatePickerSheet } from '@/components/bucket/DatePickerSheet';
import { ItemIcon } from '@/components/bucket/ItemIcon';
import { wishAge, wishAgeLabel } from '@/lib/bucket/oldWish';
import { type BucketItem, DEFAULT_GOAL_REMIND } from '@/lib/bucket/types';
import { todayKey } from '@/lib/date';
import { showAlert } from '@/lib/dialog';
import { hapticSuccess } from '@/lib/haptics';
import { ensureReminderPermission } from '@/lib/reminders';
import { trackStep } from '@/lib/steps';
import { useBucketStore } from '@/store/useBucketStore';
import { useSettingsStore } from '@/store/useSettingsStore';

/** 목표 날짜는 먼 미래까지 고를 수 있다 */
const MAX_GOAL_DATE = '2099-12-31';

/** 버킷리스트 위: 담아 두고 잊은 것 하나를 다시 물어본다 (lib/bucket/oldWish.ts가 고른 것) */
export function OldWishCard({ item }: { item: BucketItem }) {
  const updateItem = useBucketStore((s) => s.updateItem);
  const removeItems = useBucketStore((s) => s.removeItems);
  const inSpace = useBucketStore((s) => !!s.spaceId);
  const answerOldWish = useSettingsStore((s) => s.answerOldWish);
  const [pickingDate, setPickingDate] = useState(false);

  const answer = (how: 'date' | 'keep' | 'delete') => {
    trackStep('old_wish', how);
    answerOldWish(item.id);
  };

  const saveDate = (date: string, until: string | null) => {
    updateItem(item.id, { goal: { date, until, remind: DEFAULT_GOAL_REMIND } });
    hapticSuccess();
    answer('date');
    // 목표 날짜 알림이 기본으로 켜지므로 권한을 물어본다 (이미 있으면 그냥 넘어간다)
    void ensureReminderPermission(true).catch(() => {});
  };

  const confirmDelete = () =>
    showAlert(
      `'${item.title}' 지울까요?`,
      inSpace
        ? '같이 쓰는 사람에게도 안 보여요. 48시간 안에는 설정 > 휴지통에서 되살릴 수 있어요.'
        : '48시간 안에는 설정 > 휴지통에서 되살릴 수 있어요.',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '지우기',
          style: 'destructive',
          onPress: () => {
            removeItems([item.id]);
            answer('delete');
          },
        },
      ]
    );

  return (
    <View className="gap-3 rounded-2xl px-4 py-3 bg-accent">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${item.title} 열기`}
        onPress={() =>
          router.push({ pathname: '/item/[id]', params: { id: item.id } })
        }
        className="flex-row items-center gap-3 active:opacity-70"
      >
        <ItemIcon item={item} size={40} iconSize={18} bare />
        <View className="flex-1 gap-0.5">
          <Text weight="600" size={15} numberOfLines={2}>
            {item.title}
          </Text>
          <Text size={13} className="text-muted-foreground">
            {`${wishAgeLabel(wishAge(item, todayKey()))}. 아직 하고 싶어요?`}
          </Text>
        </View>
      </Pressable>
      <View className="flex-row gap-2">
        <Button
          size="sm"
          hitSlop={4}
          label="날짜 정하기"
          className="flex-1"
          onPress={() => setPickingDate(true)}
        />
        <Button
          size="sm"
          hitSlop={4}
          variant="soft"
          label="그대로 두기"
          className="flex-1 bg-background"
          onPress={() => answer('keep')}
        />
        <Button
          size="sm"
          hitSlop={4}
          variant="ghost"
          label="지우기"
          className="px-3"
          onPress={confirmDelete}
        />
      </View>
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
