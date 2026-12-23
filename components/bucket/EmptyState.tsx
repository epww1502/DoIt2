import type { LucideIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Button, IconCircle, Text } from '@/components/atoms';

type EmptyStateProps = {
  /** 없으면 아이콘 없이 글자만 */
  icon?: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  /** 주 버튼 바로 아래 두 번째 버튼 (테두리만) */
  extraLabel?: string;
  onExtra?: () => void;
  /** 주 버튼 아래 보조 버튼 (작은 회색 글씨) */
  secondaryLabel?: string;
  onSecondary?: () => void;
};

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  extraLabel,
  onExtra,
  secondaryLabel,
  onSecondary,
}: EmptyStateProps) {
  return (
    <View className="flex-1 items-center justify-center gap-2 px-8 py-16">
      {icon ? <IconCircle icon={icon} /> : null}
      <Text weight="700" size={18} className={icon ? 'mt-2' : undefined}>
        {title}
      </Text>
      <Text variant="muted" className="text-center">
        {description}
      </Text>
      {actionLabel && onAction ? (
        <Button
          label={actionLabel}
          size="md"
          onPress={onAction}
          className="mt-4"
        />
      ) : null}
      {extraLabel && onExtra ? (
        <Button
          label={extraLabel}
          variant="outline"
          size="md"
          onPress={onExtra}
          className="mt-1"
        />
      ) : null}
      {secondaryLabel && onSecondary ? (
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={onSecondary}
          className="mt-2 px-3 py-2 active:opacity-60"
        >
          <Text size={13} className="text-muted-foreground">
            {secondaryLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
