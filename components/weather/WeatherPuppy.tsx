import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { RunningPuppy } from '@/components/weather/RunningPuppy';
import { useThemeMode } from '@/contexts/ThemeModeContext';
import type { WeatherScene } from '@/lib/weather';

const SNOWMAN = require('@/assets/images/weather/snowman.webp');
const GROUND = {
  snow: { light: '#ffffff', dark: '#b9cde0' },
  rain: { light: '#a9c3d9', dark: '#34506d' },
};

/** 이 그림이 차지하는 높이 */
export const WEATHER_PUPPY_HEIGHT = 96;
const PUPPY_W = 36;
const SNOWMAN_W = 62;
const SNOWMAN_H = 83;
/** 좌우 끝에서 남기는 자리 */
const EDGE = 10;
const HILL_H = 26;

/** 땅과 뛰어다니는 강아지. 눈 오는 날에는 왼쪽 구석에 눈사람이 가만히 서 있다 */
export function WeatherPuppy({
  scene,
  snowman = true,
}: {
  scene: WeatherScene;
  /** 눈 오는 날 눈사람을 세울지. 카드에 가려지는 화면에서는 뺀다 */
  snowman?: boolean;
}) {
  const dark = useThemeMode().colorScheme === 'dark';
  const ground = GROUND[scene][dark ? 'dark' : 'light'];
  const [width, setWidth] = useState(0);

  return (
    <Animated.View
      entering={FadeIn.duration(300)}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ height: WEATHER_PUPPY_HEIGHT }}
    >
      <Svg
        width="100%"
        height={HILL_H}
        viewBox="0 0 100 26"
        preserveAspectRatio="none"
        style={{ position: 'absolute', bottom: 0 }}
      >
        <Path d="M0 14 Q50 -10 100 14 V26 H0Z" fill={ground} />
      </Svg>
      {/* 버튼과 탭바 뒤로 화면 바닥까지 이어지는 땅 */}
      <View style={[styles.ground, { backgroundColor: ground }]} />
      {scene === 'snow' && snowman ? (
        <Image
          source={SNOWMAN}
          style={{
            position: 'absolute',
            left: EDGE,
            bottom: 8,
            width: SNOWMAN_W,
            height: SNOWMAN_H,
          }}
        />
      ) : null}
      {width > 0 ? (
        <RunningPuppy
          scene={scene}
          width={width}
          size={PUPPY_W}
          edge={EDGE}
          bottom={5}
          restAt={EDGE + SNOWMAN_W}
        />
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  ground: {
    position: 'absolute',
    top: WEATHER_PUPPY_HEIGHT - 1,
    left: 0,
    right: 0,
    height: 600,
  },
});
