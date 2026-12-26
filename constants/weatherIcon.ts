import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Sun,
  Thermometer,
  type LucideIcon,
} from 'lucide-react-native';

/** 날씨 이모지(lib/weather.ts의 describe)를 화면에서는 선 아이콘으로 그린다 */
export const WEATHER_ICON: Record<string, LucideIcon> = {
  '☀️': Sun,
  '🌤️': CloudSun,
  '☁️': Cloud,
  '🌫️': CloudFog,
  '🌦️': CloudDrizzle,
  '🌧️': CloudRain,
  '🌨️': CloudSnow,
  '⛈️': CloudLightning,
  '🌡️': Thermometer,
};

export const weatherIcon = (emoji: string): LucideIcon =>
  WEATHER_ICON[emoji] ?? Thermometer;
