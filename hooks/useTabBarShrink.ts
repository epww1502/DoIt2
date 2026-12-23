import { useEffect, useRef } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { makeMutable, withTiming } from 'react-native-reanimated';

import { nextShrink, type ShrinkState } from '@/lib/tabBarShrink';

/** 탭바가 작아진 정도 (0: 이름까지 보임, 1: 아이콘만). 탭바와 탭 화면들이 같이 쓴다 */
export const tabBarShrink = makeMutable(0);

/** 지금 작아져 있는지. 탭마다 따로 기억하면 다른 탭에 다녀온 뒤 어긋난다 */
let shrunk = false;

function shrinkTabBar(on: boolean) {
  if (on === shrunk) return;
  shrunk = on;
  tabBarShrink.set(withTiming(on ? 1 : 0, { duration: 220 }));
}

/** 탭바를 다시 펼친다 (다른 탭으로 갔을 때) */
export const expandTabBar = () => shrinkTabBar(false);

/**
 * 탭 화면의 스크롤 목록에 {...useTabBarScroll()}로 넘긴다. 내리면 탭바가 작아지고 올리면 펼쳐진다.
 * view가 바뀌면 (목록 → 지도 등 다른 목록으로 갈아끼우면) 다시 펼친다
 */
export function useTabBarScroll(view?: string) {
  const state = useRef<ShrinkState>({ y: 0, shrunk: false });

  useEffect(() => {
    state.current = { y: 0, shrunk: false };
    expandTabBar();
  }, [view]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const next = nextShrink(
      state.current,
      contentOffset.y,
      contentSize.height - layoutMeasurement.height
    );
    // 방향을 정할 만큼 움직였을 때만 바꾼다
    if (next !== state.current) shrinkTabBar(next.shrunk);
    state.current = next;
  };

  return { onScroll, scrollEventThrottle: 16 };
}
