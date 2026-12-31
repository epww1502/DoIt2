import { router } from 'expo-router';
import { X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button, Icon, Text } from '@/components/atoms';
import { ItemIcon } from '@/components/bucket/ItemIcon';
import { QuickDateSheet } from '@/components/bucket/QuickDateSheet';
import { afterPlanLabel, recordDates } from '@/lib/bucket/afterPlan';
import type { BucketItem } from '@/lib/bucket/types';
import { hapticSuccess } from '@/lib/haptics';
import { ensureReminderPermission } from '@/lib/reminders';
import { trackStep } from '@/lib/steps';
import { useBucketStore } from '@/store/useBucketStore';

/** 버킷리스트 위: 정한 날이 막 지난 것 하나를 "어땠어요?" 하고 묻는다 (lib/bucket/afterPlan.ts가 고른 것) */
export function AfterPlanCard({
  item,
  onDismiss,
}: {
  item: BucketItem;
  onDismiss: () => void;
}) {
  const updateItem = useBucketStore((s) => s.updateItem);
  const [picking, setPicking] = useState(false);
  const goal = item.goal!;

  const record = () => {
    trackStep('after_plan', 'record');
    router.push({
      pathname: '/record/[id]',
      params: { id: item.id, ...recordDates(goal) },
    });
  };

  const redate = (date: string, until: string | null) => {
    trackStep('after_plan', 'redate');
    // 고른 알림은 그대로 두고 날만 옮긴다 (하루에 묶은 순서는 그날 것이라 뺀다)
    updateItem(item.id, { goal: { date, until, remind: goal.remind } });
    hapticSuccess();
    if (goal.remind.length > 0) {
      void ensureReminderPermission(true).catch(() => {});
    }
  };

  const undate = () => {
    trackStep('after_plan', 'undate');
    setPicking(false);
    updateItem(item.id, { goal: null });
  };

  return (
    <View className="gap-3 rounded-2xl px-4 py-3 bg-accent">
      <View className="flex-row items-start gap-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${item.title} 열기`}
          onPress={() =>
            router.push({ pathname: '/item/[id]', params: { id: item.id } })
          }
          className="flex-1 flex-row items-center gap-3 active:opacity-70"
        >
          <ItemIcon item={item} size={40} iconSize={18} bare />
          <View className="flex-1 gap-0.5">
            <Text weight="600" size={15} numberOfLines={2}>
              {`${item.title}, 어땠어요?`}
            </Text>
            <Text size={13} className="text-muted-foreground">
              {afterPlanLabel(item)}
            </Text>
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="어땠어요 안내 닫기"
          hitSlop={12}
          onPress={() => {
            trackStep('after_plan', 'close');
            onDismiss();
          }}
          className="pt-0.5 active:opacity-60"
        >
          <Icon as={X} size={16} className="text-muted-foreground" />
        </Pressable>
      </View>
      <View className="flex-row gap-2">
        <Button
          size="sm"
          hitSlop={4}
          label="기록 남기기"
          className="flex-1"
          onPress={record}
        />
        <Button
          size="sm"
          hitSlop={4}
          variant="soft"
          label={item.kind === 'place' ? '못 갔어요' : '못 했어요'}
          className="flex-1 bg-background"
          onPress={() => setPicking(true)}
        />
      </View>
      <QuickDateSheet
        visible={picking}
        item={item}
        title={
          item.kind === 'place' ? '언제 다시 갈까요?' : '언제 다시 할까요?'
        }
        onPick={redate}
        onClose={() => setPicking(false)}
        extra={{ label: '날짜 없이 목록에 둘게요', onPress: undate }}
      />
    </View>
  );
}
