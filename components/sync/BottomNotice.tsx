import { X, type LucideIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/atoms';
import { SOFT_SHADOW } from '@/constants/shadow';

type BottomNoticeProps = {
  icon: LucideIcon;
  text: string;
  action: string;
  onAction: () => void;
  onClose: () => void;
  /** 화면 아래에서 띄울 높이 */
  bottom: number;
};

/** 화면 아래에 뜨는 알약 모양 띠: 한 줄 안내, 버튼 하나, 닫기 */
export function BottomNotice({
  icon,
  text,
  action,
  onAction,
  onClose,
  bottom,
}: BottomNoticeProps) {
  return (
    <View
      pointerEvents="box-none"
      className="absolute inset-x-4"
      style={{ bottom }}
    >
      <View
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        className="flex-row items-center gap-2 rounded-full bg-card py-2 pl-4 pr-2"
        style={SOFT_SHADOW}
      >
        <Icon as={icon} size={16} className="text-primary" />
        <Text weight="600" size={14} className="flex-1" numberOfLines={1}>
          {text}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={onAction}
          className="h-9 justify-center rounded-full bg-primary px-4"
        >
          <Text weight="600" size={13} className="text-primary-foreground">
            {action}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="닫기"
          hitSlop={8}
          onPress={onClose}
          className="h-9 w-9 items-center justify-center"
        >
          <Icon as={X} size={16} className="text-muted-foreground" />
        </Pressable>
      </View>
    </View>
  );
}
