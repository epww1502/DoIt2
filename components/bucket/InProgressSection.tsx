import { View } from 'react-native';

import type { BucketItem } from '@/lib/bucket/types';
import { cn } from '@/lib/utils';

import { BucketRow } from './BucketRow';

/** 버킷리스트 맨 위: 시작하기를 눌러 진행 중인 항목들 (먼저 시작한 것부터) */
export function InProgressSection({
  items,
  className,
}: {
  items: BucketItem[];
  className?: string;
}) {
  if (items.length === 0) return null;
  const sorted = [...items].sort((a, b) =>
    (a.started?.date ?? '').localeCompare(b.started?.date ?? '')
  );

  return (
    <View className={cn('gap-3', className)}>
      {sorted.map((item) => (
        <BucketRow
          key={item.id}
          item={item}
          selecting={false}
          selected={false}
          onLongPress={() => {}}
          onToggle={() => {}}
        />
      ))}
    </View>
  );
}
