import dayjs from 'dayjs';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/atoms';
import { CategoryIcon } from '@/components/bucket/CategoryIcon';
import { openPlaced } from '@/hooks/useAllSpaces';
import type { BucketItem } from '@/lib/bucket/types';

/** 기념일 화면: 이 기념일에 하기로 한 것. 누르면 그 항목으로 */
export function LinkedItems({
  items,
  spaceId,
}: {
  items: BucketItem[];
  spaceId: string | null;
}) {
  return (
    <View className="gap-2">
      {items.map((item) => (
        <Pressable
          key={item.id}
          accessibilityRole="button"
          onPress={() => openPlaced({ spaceId, item })}
          className="flex-row items-center gap-3 rounded-2xl border border-border bg-card p-3 active:opacity-80"
        >
          <CategoryIcon category={item.category} size={20} />
          <View className="flex-1 gap-0.5">
            <Text weight="600" size={15} numberOfLines={1}>
              {item.title}
            </Text>
            <Text variant="muted" size={12} numberOfLines={1}>
              {[
                item.anniversary?.label,
                item.goal
                  ? dayjs(item.goal.date).format('M월 D일 (dd)')
                  : '날짜 미정',
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>
          <Icon as={ChevronRight} size={16} className="text-muted-foreground" />
        </Pressable>
      ))}
    </View>
  );
}
