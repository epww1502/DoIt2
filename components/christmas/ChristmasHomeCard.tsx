import { ChevronRight, X } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/atoms';
import {
  ChristmasLights,
  ChristmasTree,
  PINE,
} from '@/components/christmas/ChristmasArt';

type ChristmasHomeCardProps = {
  title: string;
  count: number;
  onPress: () => void;
  onDismiss: () => void;
};

/** 크리스마스까지 홈 맨 위에 두는 카드. 누르면 크리스마스 추천 모음으로 간다. 닫을 수 있다 */
export function ChristmasHomeCard({
  title,
  count,
  onPress,
  onDismiss,
}: ChristmasHomeCardProps) {
  const line = '혼자여도, 함께여도 좋은 것들로 골랐어요';
  return (
    <View
      className="overflow-hidden rounded-3xl"
      style={{ backgroundColor: PINE }}
    >
      <ChristmasLights />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title} ${line}. 추천 ${count}개 보기`}
        onPress={onPress}
        className="flex-row items-center gap-3 px-4 pb-4 pt-7 active:opacity-80"
      >
        <ChristmasTree size={56} />
        <View className="flex-1 gap-1">
          <Text weight="700" size={17} className="pr-6 text-white">
            {title}
          </Text>
          <Text size={13} className="text-white/90">
            {line}
          </Text>
          <View className="flex-row items-center gap-0.5 pt-0.5">
            <Text weight="600" size={13} style={{ color: '#FFD166' }}>
              추천 {count}개 보러 가기
            </Text>
            <Icon as={ChevronRight} size={14} color="#FFD166" />
          </View>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title} 안내 닫기`}
        hitSlop={10}
        onPress={onDismiss}
        className="absolute right-3 top-6 p-1 active:opacity-60"
      >
        <Icon as={X} size={16} color="#FFFFFF" />
      </Pressable>
    </View>
  );
}
