import { MapPin, Thermometer, type LucideIcon } from 'lucide-react-native';
import { Linking, Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/atoms';
import { weatherIcon } from '@/constants/weatherIcon';
import type { WeatherState } from '@/hooks/useTodayWeather';

type WeatherBannerProps = {
  /** 내 위치 날씨 */
  state: WeatherState;
  onReload: () => void;
  /** 위치 권한을 묻고 날씨를 켠다 */
  onTurnOn: () => void;
  /** 내 위치나 장소 중 어디든 비 때문에 실외를 빼야 하는지 */
  rainMatters: boolean;
  /** '실외 포함'이 켜져 있는지 (스위치는 화면에 따로 있다) */
  includeOutdoor: boolean;
  /** 비 때문에 빠진 실외 항목 수 */
  excludedCount: number;
};

function ActionText({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" hitSlop={8} onPress={onPress}>
      <Text weight="600" size={13} className="text-primary">
        {label}
      </Text>
    </Pressable>
  );
}

/** 비 때문에 실외를 어떻게 하는지 한 줄 (장소 날씨까지 반영된 결과) */
function rainDetail(
  rainMatters: boolean,
  includeOutdoor: boolean,
  excludedCount: number
) {
  if (!rainMatters) return '실외도 좋은 날이에요';
  if (includeOutdoor) return '실외도 같이 뽑아요';
  return excludedCount > 0
    ? `비 오는 곳의 실외 ${excludedCount}개 빼고 뽑아요`
    : // 후보(필터·이미 해본 것 포함 여부)에 실외가 없으면 뺄 것도 없다고 알려준다
      '지금 후보엔 실외가 없어요';
}

/** '오늘 뭐 하지' 위의 오늘 날씨 안내 (제목은 내 위치 날씨) */
export function WeatherBanner({
  state,
  onReload,
  onTurnOn,
  rainMatters,
  includeOutdoor,
  excludedCount,
}: WeatherBannerProps) {
  let icon: LucideIcon = Thermometer;
  let title: string;
  let detail: string;
  let action: React.ReactNode = null;

  switch (state.status) {
    case 'loading':
      title = '오늘 날씨를 확인하고 있어요';
      detail = rainMatters
        ? rainDetail(rainMatters, includeOutdoor, excludedCount)
        : '비가 오면 실외는 빼고 뽑아요';
      break;
    case 'ask':
      title = '비 오는 날엔 실외를 빼 드려요';
      detail = rainMatters
        ? rainDetail(rainMatters, includeOutdoor, excludedCount)
        : '내 위치로 오늘 날씨를 봐요';
      action = <ActionText label="날씨 켜기" onPress={onTurnOn} />;
      break;
    case 'denied':
      icon = MapPin;
      title = '위치 권한이 없어요';
      // 장소 좌표가 있는 항목은 권한 없이도 그 장소 날씨로 판단한다
      detail = rainMatters
        ? rainDetail(rainMatters, includeOutdoor, excludedCount)
        : '장소를 고른 항목은 그 장소 날씨로 봐요';
      action = (
        <ActionText label="설정 열기" onPress={() => Linking.openSettings()} />
      );
      break;
    case 'error':
      if (state.reason === 'location') {
        icon = MapPin;
        title = '내 위치를 찾지 못했어요';
        detail = '위치(GPS)가 켜져 있는지 봐 주세요';
      } else {
        title = '날씨를 불러오지 못했어요';
        // 장소 날씨로 뺀 게 있으면 그걸 알려준다
        detail = rainMatters
          ? rainDetail(rainMatters, includeOutdoor, excludedCount)
          : '날씨와 상관없이 모두 뽑아요';
      }
      action = <ActionText label="다시 시도" onPress={onReload} />;
      break;
    case 'ready': {
      const { weather } = state;
      icon = weatherIcon(weather.emoji);
      title = `오늘 ${weather.summary} · 비 올 확률 ${weather.rainChance}%`;
      detail = rainDetail(rainMatters, includeOutdoor, excludedCount);
      break;
    }
  }

  return (
    <View className="mx-5 mb-4 flex-row items-center gap-3 rounded-2xl px-4 py-3 bg-accent">
      <Icon as={icon} size={22} className="text-primary" />
      {/* 어느 상태든 제목 한 줄 + 설명 한 줄로 높이를 같게 둔다.
          날씨를 받는 중 → 받음 → 실패로 바뀔 때 아래 화면이 튀지 않게 (글자를 키운 폰에서도) */}
      <View className="flex-1 gap-0.5">
        <Text weight="600" size={14} numberOfLines={1}>
          {title}
        </Text>
        <Text size={12} numberOfLines={1} className="text-muted-foreground">
          {detail}
        </Text>
      </View>
      {action}
    </View>
  );
}
