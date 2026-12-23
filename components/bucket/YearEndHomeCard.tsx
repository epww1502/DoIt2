import { ChevronRight, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/atoms';
import { RecapArt } from '@/components/bucket/RecapArt';
import { RECAP_GOLD, recapColor } from '@/lib/bucket/recapTheme';

type YearEndHomeCardProps = {
  title: string;
  total: number;
  onPress: () => void;
  onDismiss: () => void;
};

/** 12월 26일부터 1월 중순까지 홈에 두는 한 해 돌아보기 카드 (그 전에는 크리스마스 카드가 크게 있어 얇은 안내로 둔다) */
export function YearEndHomeCard({
  title,
  total,
  onPress,
  onDismiss,
}: YearEndHomeCardProps) {
  const [width, setWidth] = useState(0);
  const line = '작은 것까지 하나하나 모아 뒀어요';
  return (
    <View
      className="overflow-hidden rounded-3xl"
      style={{ backgroundColor: recapColor('yearend', '') }}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      {width > 0 ? <RecapArt theme="yearend" width={width} /> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title} ${line}. 해낸 것 ${total}개 돌아보기`}
        onPress={onPress}
        className="gap-1 py-5 pl-5 pr-28 active:opacity-80"
      >
        <Text weight="700" size={17} className="text-white">
          {title}
        </Text>
        <Text size={13} className="text-white/90">
          {line}
        </Text>
        <View className="flex-row items-center gap-0.5 pt-0.5">
          <Text weight="600" size={13} style={{ color: RECAP_GOLD }}>
            {`해낸 것 ${total}개 돌아보기`}
          </Text>
          <Icon as={ChevronRight} size={14} color={RECAP_GOLD} />
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title} 안내 닫기`}
        hitSlop={10}
        onPress={onDismiss}
        className="absolute right-2 top-2 p-1 active:opacity-60"
      >
        <Icon as={X} size={16} color="#FFFFFF" />
      </Pressable>
    </View>
  );
}
