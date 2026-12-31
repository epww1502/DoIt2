import {
  Check,
  Clock,
  Heart,
  Plus,
  Sun,
  UserRound,
  type LucideIcon,
} from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/atoms';
import { ItemIcon } from '@/components/bucket/ItemIcon';
import { SOFT_SHADOW } from '@/constants/shadow';
import type { BucketItem } from '@/lib/bucket/types';
import { weekendMeta, type WeekendReason } from '@/lib/bucket/weekend';
import { cn } from '@/lib/utils';

const REASON_ICON: Record<WeekendReason['kind'], LucideIcon> = {
  mine: UserRound,
  want: Heart,
  weather: Sun,
  old: Clock,
};

/** 주말 후보 하나. 누르면 고르고, 다시 누르면 뺀다 */
export function CandidateCard({
  item,
  reason,
  selected,
  onPress,
}: {
  item: BucketItem;
  reason: WeekendReason | null;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={[item.title, reason?.text].filter(Boolean).join(', ')}
      onPress={onPress}
      // 고르면 테두리가 두꺼워지는 만큼 안쪽을 줄여 카드가 움직이지 않게 한다
      className={cn(
        'flex-row items-center gap-3 rounded-3xl active:opacity-80',
        selected
          ? 'border-2 border-primary bg-background p-[15px]'
          : 'border border-border bg-card p-4'
      )}
      style={selected ? undefined : SOFT_SHADOW}
    >
      <ItemIcon item={item} size={48} iconSize={22} bare />
      <View className="flex-1 items-start gap-1">
        <Text weight="600" size={17} numberOfLines={2}>
          {item.title}
        </Text>
        <Text variant="muted" size={13} numberOfLines={1}>
          {weekendMeta(item)}
        </Text>
        {reason ? (
          <View className="mt-1 flex-row items-center gap-1.5 rounded-full px-2.5 py-1 bg-accent">
            <Icon
              as={REASON_ICON[reason.kind]}
              size={13}
              className="text-primary"
            />
            <Text weight="600" size={12} className="text-primary">
              {reason.text}
            </Text>
          </View>
        ) : null}
      </View>
      <View
        className={cn(
          'h-8 w-8 items-center justify-center rounded-full',
          selected ? 'bg-primary' : 'border-2 border-border'
        )}
      >
        <Icon
          as={selected ? Check : Plus}
          size={selected ? 18 : 16}
          strokeWidth={selected ? 3 : 2}
          className={
            selected ? 'text-primary-foreground' : 'text-muted-foreground'
          }
        />
      </View>
    </Pressable>
  );
}
