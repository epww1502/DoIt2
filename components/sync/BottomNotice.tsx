import { X, type LucideIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/atoms';
import { useTabBarHeight } from '@/components/TabBar';
import { SOFT_SHADOW } from '@/constants/shadow';
import { useAnnounceBottomNotice } from '@/hooks/useBottomNotice';

type BottomNoticeProps = {
  icon: LucideIcon;
  text: string;
  action: string;
  onAction: () => void;
  onClose: () => void;
};

/**
 * 탭바 바로 위에 뜨는 알약 모양 띠: 한 줄 안내, 버튼 하나, 닫기.
 * 뒤의 카드와 섞이지 않게 카드보다 한 단계 진한(어두운 화면은 밝은) 색을 쓴다.
 * 떠 있는 동안 + 버튼은 띠 위로 비킨다 (useBottomNoticeLift).
 * ponytail: 탭 밖 화면에서도 같은 높이에 뜬다. 거슬리면 화면별 아래 여백을 받아 쓴다.
 */
export function BottomNotice({
  icon,
  text,
  action,
  onAction,
  onClose,
}: BottomNoticeProps) {
  const bottom = useTabBarHeight();
  useAnnounceBottomNotice();
  return (
    <View
      pointerEvents="box-none"
      className="absolute inset-x-4"
      style={{ bottom }}
    >
      <View
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        className="flex-row items-center gap-2 rounded-full bg-border py-2 pl-4 pr-2"
        style={SOFT_SHADOW}
      >
        <Icon as={icon} size={16} className="text-primary" />
        <Text weight="600" size={14} className="flex-1" numberOfLines={1}>
          {text}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={onAction}
          className="h-9 justify-center rounded-full bg-primary px-4 active:opacity-70"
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
          className="h-9 w-9 items-center justify-center active:opacity-60"
        >
          <Icon as={X} size={16} className="text-muted-foreground" />
        </Pressable>
      </View>
    </View>
  );
}
