import type { LucideIcon } from 'lucide-react-native';
import { Pressable } from 'react-native';

import { CategoryIcon } from '@/components/bucket/CategoryIcon';
import { categoryTint } from '@/constants/categoryTint';
import { useThemeMode } from '@/contexts/ThemeModeContext';
import type { CategoryKey } from '@/lib/bucket/types';
import { cn } from '@/lib/utils';
import { onPrimary } from '@/constants/themeSurface';
import { usePrimaryColor } from '@/store/useSettingsStore';

import { Icon } from './Icon';
import { Text } from './Text';

type ChipProps = {
  label: string;
  /** 글자 앞에 붙는 선 아이콘 (카테고리 칩은 category로) */
  icon?: LucideIcon;
  selected?: boolean;
  /** 카테고리 칩이면 고르지 않았을 때 그 카테고리의 파스텔 색으로 */
  category?: CategoryKey;
  onPress?: () => void;
};

export function Chip({
  label,
  icon,
  selected = false,
  category,
  onPress,
}: ChipProps) {
  const { colorScheme } = useThemeMode();
  const onColor = onPrimary(usePrimaryColor());
  const tint =
    category && !selected ? categoryTint(category, colorScheme) : null;
  const textClass = selected ? 'text-primary-foreground' : 'text-foreground';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onPress={onPress}
      className={cn(
        'h-10 flex-row items-center justify-center gap-1 rounded-full border px-4 active:opacity-70',
        selected ? 'border-primary bg-primary' : 'border-border bg-card'
      )}
      style={
        tint ? { backgroundColor: tint.bg, borderColor: tint.border } : null
      }
    >
      {category ? (
        <CategoryIcon
          category={category}
          size={15}
          color={selected ? onColor : undefined}
        />
      ) : icon ? (
        <Icon as={icon} size={15} className={textClass} />
      ) : null}
      <Text size={14} weight="500" numberOfLines={1} className={textClass}>
        {label}
      </Text>
    </Pressable>
  );
}
