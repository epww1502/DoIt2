import type { LucideIcon } from 'lucide-react-native';
import { X } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Modal, Pressable, View } from 'react-native';
import Animated, {
  FadeInDown,
  useAnimatedStyle,
} from 'react-native-reanimated';

import { expandTabBar, tabBarShrink } from '@/hooks/useTabBarShrink';

import { Fab } from './Fab';
import { Icon } from './Icon';
import { Text } from './Text';

/** 펼쳤을 때와 줄었을 때 크기 */
const SIZE = 48;
const SMALL_SIZE = 44;
/** 탭바가 줄 때(60→46) 윗변이 내려오는 만큼 */
const TAB_BAR_DROP = 7;

type FabMenuProps = {
  accessibilityLabel: string;
  /** 화면 아래에서 띄울 높이 (떠 있는 탭바 위) */
  bottom: number;
  /** 위에서부터 */
  items: { label: string; icon: LucideIcon; onPress: () => void }[];
};

/** 오른쪽 아래에 떠 있는 자리. 목록을 내리면 탭바와 같이 작아진다 */
export function FabSpot({
  bottom,
  children,
}: {
  /** 화면 아래에서 띄울 높이 (떠 있는 탭바 위) */
  bottom: number;
  children: ReactNode;
}) {
  // 오른쪽 끝과 탭바 사이 틈은 그대로 두고 줄인다
  const shrinkStyle = useAnimatedStyle(() => {
    const less = (SIZE - SMALL_SIZE) * tabBarShrink.get();
    return {
      transform: [
        { translateX: less / 2 },
        { translateY: TAB_BAR_DROP * tabBarShrink.get() + less / 2 },
        { scale: (SIZE - less) / SIZE },
      ],
    };
  });
  return (
    <Animated.View
      style={[{ position: 'absolute', right: 20, bottom }, shrinkStyle]}
    >
      {children}
    </Animated.View>
  );
}

/** 오른쪽 아래 + 버튼. 누르면 ×로 바뀌고 고를 것이 위로 떠오른다 (탭바까지 어두워지게 Modal로 덮는다) */
export function FabMenu({ accessibilityLabel, bottom, items }: FabMenuProps) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <FabSpot bottom={bottom}>
        <Fab
          accessibilityLabel={accessibilityLabel}
          accessibilityState={{ expanded: open }}
          onPress={() => {
            // 메뉴의 × 자리와 맞게 다시 커진다
            expandTabBar();
            setOpen(true);
          }}
        />
      </FabSpot>
      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={close}
        statusBarTranslucent
        navigationBarTranslucent
      >
        <View className="flex-1">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="닫기"
            onPress={close}
            className="absolute inset-0 bg-black/50"
          />
          <View
            pointerEvents="box-none"
            className="absolute right-5 items-end gap-4"
            style={{ bottom }}
          >
            {items.map((item, i) => (
              <Animated.View
                key={item.label}
                entering={FadeInDown.duration(180).delay(
                  (items.length - 1 - i) * 40
                )}
              >
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    close();
                    item.onPress();
                  }}
                  className="flex-row items-center gap-3 active:opacity-80"
                >
                  <View className="rounded-xl bg-card px-4 py-2.5">
                    <Text weight="600" size={15}>
                      {item.label}
                    </Text>
                  </View>
                  {/* + 버튼과 가운데를 맞춘다 */}
                  <View style={{ width: SIZE }} className="items-center">
                    <View className="h-12 w-12 items-center justify-center rounded-full bg-card">
                      <Icon as={item.icon} size={22} className="text-primary" />
                    </View>
                  </View>
                </Pressable>
              </Animated.View>
            ))}
            <Fab icon={X} accessibilityLabel="닫기" onPress={close} />
          </View>
        </View>
      </Modal>
    </>
  );
}
