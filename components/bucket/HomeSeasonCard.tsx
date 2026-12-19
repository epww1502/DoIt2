import { ChevronRight, X, type LucideIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/atoms';

type HomeSeasonCardProps = {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  onPress: () => void;
  onDismiss: () => void;
};

/** 버킷리스트 위에 그 무렵에만 보이는 얇은 안내 (크리스마스 추천, 한 해 돌아보기). 닫을 수 있다 */
export function HomeSeasonCard({
  icon,
  title,
  subtitle,
  onPress,
  onDismiss,
}: HomeSeasonCardProps) {
  return (
    <View className="flex-row items-center gap-3 rounded-2xl px-4 py-3 bg-accent">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title} ${subtitle}`}
        onPress={onPress}
        className="flex-1 flex-row items-center gap-3 active:opacity-70"
      >
        <Icon as={icon} size={20} className="text-primary" />
        <View className="flex-1 gap-0.5">
          <Text weight="600" size={14} numberOfLines={1}>
            {title}
          </Text>
          <Text size={12} numberOfLines={1} className="text-muted-foreground">
            {subtitle}
          </Text>
        </View>
        <Icon as={ChevronRight} size={16} className="text-muted-foreground" />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title} 안내 닫기`}
        hitSlop={10}
        onPress={onDismiss}
        className="active:opacity-60"
      >
        <Icon as={X} size={16} className="text-muted-foreground" />
      </Pressable>
    </View>
  );
}
