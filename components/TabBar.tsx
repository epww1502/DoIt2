import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { CircleCheck, ListChecks, Settings } from 'lucide-react-native';
import { useEffect, type ComponentType } from 'react';
import {
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassBackground, useBlurTarget } from '@/components/atoms/Glass';
import { PlateDiceIcon } from '@/components/bucket/PlateDiceIcon';
import { fontStyle } from '@/constants/fonts';
import { mixHex } from '@/constants/themeSurface';
import { themeColors } from '@/constants/colors';
import { useThemeMode } from '@/contexts/ThemeModeContext';
import { useSurface } from '@/hooks/useSurface';
import { expandTabBar, tabBarShrink } from '@/hooks/useTabBarShrink';
import { usePrimaryColor } from '@/store/useSettingsStore';

/** 이름까지 보일 때와 아이콘만 보일 때의 높이 */
const HEIGHT = 60;
const SMALL_HEIGHT = 46;
/** 화면 좌우에서 띄우는 여백 */
const SIDE = 24;
const SMALL_SIDE = 48;
/** 태블릿처럼 넓은 화면에서 너무 길어지지 않게 */
const MAX_WIDTH = 440;
/** 화면 맨 아래(홈 막대 위)와, 위쪽 내용에서 띄우는 여백 */
const BOTTOM = 16;
const TOP = 8;
/** 알약 테두리와 고른 탭 타원 사이 */
const PAD = 4;
const LABEL_HEIGHT = 15;

/** 아이콘이 살짝 줄었다가 통 튀어 돌아오는 스프링 */
const BOUNCE_SPRING = { damping: 7, stiffness: 320, mass: 0.6 };

/** 탭 아이콘으로 쓸 수 있는 모양 (lucide 아이콘 또는 직접 그린 아이콘) */
type TabIconComponent = ComponentType<{
  size?: number;
  color?: string;
  /** 직접 그린 아이콘이 겹친 부분을 가릴 때 칠하는 바탕색 */
  cutout?: string;
}>;

const ICONS: Record<string, TabIconComponent> = {
  index: ListChecks,
  done: CircleCheck,
  pick: PlateDiceIcon,
  settings: Settings,
};

/** 떠 있는 탭바가 덮는 높이. 탭 화면은 useTabBarSpace()로 받아 아래를 띄운다 */
export function useTabBarHeight() {
  return TOP + HEIGHT + BOTTOM + useSafeAreaInsets().bottom;
}

/**
 * 화면 위에 떠 있는 흐린 유리 알약 탭바. 고른 탭은 테마색을 옅게 깐 타원.
 * 목록을 내리면 이름이 사라지며 작아지고, 올리면 돌아온다 (useTabBarScroll)
 */
export function TabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
}: BottomTabBarProps) {
  const dark = useThemeMode().colorScheme === 'dark';
  const primary = usePrimaryColor();
  const surface = useSurface();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const wide = Math.min(width - SIDE * 2, MAX_WIDTH);
  const small = wide - (SMALL_SIDE - SIDE) * 2;
  const count = state.routes.length;
  const blurTarget = useBlurTarget(state.routes[state.index]?.key);

  const position = useSharedValue(state.index);
  useEffect(() => {
    position.set(withTiming(state.index, { duration: 200 }));
    // 다른 탭은 맨 위부터일 수도 있어서 늘 펼친 채로 시작한다
    expandTabBar();
  }, [position, state.index]);

  const pillStyle = useAnimatedStyle(() => ({
    width: interpolate(tabBarShrink.get(), [0, 1], [wide, small]),
    height: interpolate(tabBarShrink.get(), [0, 1], [HEIGHT, SMALL_HEIGHT]),
  }));
  const chosenStyle = useAnimatedStyle(() => {
    // 테두리 1씩을 뺀 안쪽 폭
    const inner =
      interpolate(tabBarShrink.get(), [0, 1], [wide, small]) - 2 - PAD * 2;
    return {
      width: inner / count,
      transform: [{ translateX: (position.get() * inner) / count }],
    };
  });

  return (
    <View
      pointerEvents="box-none"
      style={[styles.area, { height: HEIGHT, bottom: BOTTOM + insets.bottom }]}
    >
      <Animated.View
        accessibilityRole="tablist"
        style={[styles.pill, { borderColor: `${surface.border}CC` }, pillStyle]}
      >
        {/* 뒤의 내용이 뿌옇게 비친다. 흐림이 안 되는 폰은 글자가 섞이지 않을 만큼의 반투명 */}
        <GlassBackground radius={HEIGHT / 2} target={blurTarget} />
        <Animated.View
          style={[
            styles.chosen,
            { backgroundColor: `${primary}${dark ? '40' : '33'}` },
            chosenStyle,
          ]}
        />
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const { options } = descriptors[route.key];
          return (
            <TabItem
              key={route.key}
              icon={ICONS[route.name]}
              label={options.title ?? route.name}
              focused={focused}
              // 옅은 바탕 위에서도 또렷하게, 밝은 화면에서는 테마색을 조금 어둡게 쓴다
              color={
                focused
                  ? dark
                    ? primary
                    : mixHex(primary, '#000000', 0.3)
                  : themeColors[dark ? 'dark' : 'light'].foreground
              }
              cutout={
                focused
                  ? mixHex(surface.card, primary, dark ? 0.25 : 0.2)
                  : surface.card
              }
              onPress={() => {
                const event = emitter.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!focused && !event.defaultPrevented)
                  navigateToTab(route.key);
              }}
              onLongPress={() =>
                emitter.emit({ type: 'tabLongPress', target: route.key })
              }
            />
          );
        })}
      </Animated.View>
    </View>
  );
}

function TabItem({
  icon: Icon,
  label,
  focused,
  color,
  cutout,
  onPress,
  onLongPress,
}: {
  icon: TabIconComponent;
  label: string;
  focused: boolean;
  color: string;
  cutout: string;
  onPress: () => void;
  onLongPress: () => void;
}) {
  // 고를 때마다 아이콘만 통 튄다
  const scale = useSharedValue(1);
  useEffect(() => {
    if (!focused) return;
    scale.set(
      withSequence(
        withTiming(0.8, { duration: 80 }),
        withSpring(1, BOUNCE_SPRING)
      )
    );
  }, [focused, scale]);
  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));
  const labelStyle = useAnimatedStyle(() => ({
    height: LABEL_HEIGHT * (1 - tabBarShrink.get()),
    // 줄어드는 동안 글자가 잘려 보이지 않게 먼저 흐려진다
    opacity: Math.max(0, 1 - tabBarShrink.get() * 2),
  }));

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: focused }}
      onPress={onPress}
      onLongPress={onLongPress}
      style={styles.item}
    >
      <Animated.View style={iconStyle}>
        {/* 직접 그린 아이콘(주사위)만 바탕색을 알려준다. lucide 아이콘에는 넘기지 않는다 */}
        <Icon
          size={21}
          color={color}
          {...(Icon === PlateDiceIcon ? { cutout } : {})}
        />
      </Animated.View>
      <Animated.Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.1}
        // 글씨체는 켤 때 고른 것을 그릴 때 읽는다 (StyleSheet는 고르기 전에 만들어진다)
        style={[styles.label, fontStyle('600'), { color }, labelStyle]}
      >
        {label}
      </Animated.Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  area: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    flexDirection: 'row',
    padding: PAD,
    borderRadius: HEIGHT / 2,
    borderWidth: 1,
    // elevation은 안드로이드에서 반투명한 바탕 안쪽까지 그림자가 비쳐서 쓰지 않는다
    boxShadow: '0 3px 12px rgba(60, 45, 35, 0.16)',
  } satisfies ViewStyle,
  chosen: {
    position: 'absolute',
    left: PAD,
    top: PAD,
    bottom: PAD,
    borderRadius: HEIGHT / 2,
  },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  label: {
    fontSize: 11,
    lineHeight: LABEL_HEIGHT,
    marginTop: 1,
  },
});
