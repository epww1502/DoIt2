import { useIsFocused } from 'expo-router';
import { View } from 'react-native';

import { WeatherBackdrop } from '@/components/weather/WeatherBackdrop';
import { WeatherPuppy } from '@/components/weather/WeatherPuppy';
import { useTabBarSpace } from '@/hooks/useTabBarSpace';
import { useTodayWeather } from '@/hooks/useTodayWeather';
import { weatherSceneOf } from '@/lib/weather';
import { useSettingsStore } from '@/store/useSettingsStore';

/**
 * 목록 탭의 눈·비 오는 날 배경: 내리는 눈·비와, 탭바 바로 위를 뛰어다니는 강아지.
 * 화면의 맨 처음에 넣어서 카드와 버튼이 모두 이 앞에 놓인다.
 */
export function ListWeather() {
  const on = useSettingsStore((s) => s.weatherScene);
  // 꺼 두었으면 날씨도 받지 않는다
  return on ? <Scene /> : null;
}

function Scene() {
  const { state } = useTodayWeather();
  // 다른 탭을 보는 동안은 멈추게 아예 뺀다
  const focused = useIsFocused();
  const tabBarSpace = useTabBarSpace();
  if (!focused || state.status !== 'ready') return null;
  const scene = weatherSceneOf(state.weather);
  if (!scene) return null;
  return (
    <>
      <WeatherBackdrop scene={scene} intensity={state.weather.intensity} />
      <View
        pointerEvents="none"
        className="absolute inset-x-0"
        style={{ bottom: tabBarSpace }}
      >
        <WeatherPuppy scene={scene} snowman={false} />
      </View>
    </>
  );
}
