import { useEffect, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  SlideInDown,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { useSheetClosing } from './SheetModal';

/** 이만큼(px) 넘게 끌거나 빠르게 튕기면 닫는다 */
const CLOSE_DISTANCE = 90;
const CLOSE_VELOCITY = 900;
/** handleOnly일 때 끌 수 있는 위쪽 높이 (손잡이·제목 부분) */
const HANDLE_HEIGHT = 56;
const NO_STYLE = {};

type SheetPanelProps = {
  onClose: () => void;
  /** 시트 안에 스크롤 목록이 있으면 true: 위쪽 손잡이 부분만 끌린다 (목록 스크롤과 겹치지 않게) */
  handleOnly?: boolean;
  /** 최대 높이 등 (예: { maxHeight: '85%' }) */
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

/**
 * 아래에서 올라오는 시트 판. 아래로 끌어 내리면 닫힌다.
 * Modal 안에서 쓴다 (배경은 Modal fade, 판만 아래에서 올라온다)
 */
export function SheetPanel({
  onClose,
  handleOnly,
  style,
  children,
}: SheetPanelProps) {
  const y = useSharedValue(0);
  const closing = useSheetClosing();
  useEffect(() => {
    // 닫히다가 다시 열리면 제자리로
    y.set(closing ? withTiming(800, { duration: 180 }) : 0);
  }, [closing, y]);

  const pan = Gesture.Pan()
    // 아래로 조금 끌어야 시작한다 (누르기·옆으로 넘기기는 그대로)
    .activeOffsetY(8)
    .failOffsetX([-16, 16])
    .onUpdate((e) => {
      y.set(Math.max(0, e.translationY));
    })
    .onEnd((e) => {
      if (e.translationY > CLOSE_DISTANCE || e.velocityY > CLOSE_VELOCITY) {
        y.set(withTiming(800, { duration: 180 }));
        runOnJS(onClose)();
      } else {
        y.set(withSpring(0, { damping: 20, stiffness: 220 }));
      }
    });
  if (handleOnly) pan.hitSlop({ top: 0, height: HANDLE_HEIGHT });

  const dragged = useAnimatedStyle(() => ({
    transform: [{ translateY: y.get() }],
  }));

  return (
    // Modal 안은 앱의 제스처 영역 밖이라 따로 감싼다
    // style이 없으면 flex: 1로 화면을 다 차지해 시트가 위로 붙는다. 그래서 늘 넘긴다
    <GestureHandlerRootView style={style ?? NO_STYLE}>
      <GestureDetector gesture={pan}>
        {/* 올라오는 움직임과 끄는 움직임이 서로 덮어쓰지 않게 나눠 건다 */}
        <Animated.View style={[{ flexShrink: 1 }, dragged]}>
          <Animated.View
            entering={SlideInDown.duration(260)}
            style={{ flexShrink: 1 }}
          >
            {children}
            {/* 끌어서 닫을 수 있다는 손잡이. 모든 시트에 똑같이 */}
            <View
              pointerEvents="none"
              className="absolute top-3 h-1 w-10 self-center rounded-full bg-border"
            />
          </Animated.View>
        </Animated.View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}
