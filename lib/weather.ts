/**
 * 오늘 날씨 (Open-Meteo, API 키 없이 비상업 무료 사용)
 * https://open-meteo.com/en/docs
 */

/** 이 확률(%) 이상이면 비 오는 날로 본다 */
export const RAIN_CHANCE_THRESHOLD = 60;

/** 비·눈·소나기·뇌우를 뜻하는 WMO 날씨 코드 */
const DRIZZLE = [51, 53, 55, 56, 57];
const RAIN = [61, 63, 65, 66, 67];
const SNOW = [71, 73, 75, 77];
const SHOWERS = [80, 81, 82, 85, 86];
const THUNDERSTORM = [95, 96, 97, 99];
const WET_CODES = new Set([
  ...DRIZZLE,
  ...RAIN,
  ...SNOW,
  ...SHOWERS,
  ...THUNDERSTORM,
]);

export type RainIntensity = 'light' | 'normal' | 'heavy';

export type TodayWeather = {
  /** 오늘 최대 강수 확률(%) */
  rainChance: number;
  /** 지금 날씨 코드 (WMO) */
  currentCode: number;
  /** 비 오는 날로 볼지 */
  isRainy: boolean;
  /** 지금 비·눈이 얼마나 오는지 */
  intensity: RainIntensity;
  /** 화면에 보여줄 짧은 설명 */
  summary: string;
  emoji: string;
};

/** WMO 날씨 코드 → 짧은 말·이모지 */
export function describe(code: number): { summary: string; emoji: string } {
  if (code === 0) return { summary: '맑음', emoji: '☀️' };
  if (code <= 2) return { summary: '구름 조금', emoji: '🌤️' };
  if (code === 3) return { summary: '흐림', emoji: '☁️' };
  if (code === 45 || code === 48) return { summary: '안개', emoji: '🌫️' };
  if (code >= 51 && code <= 57) return { summary: '이슬비', emoji: '🌦️' };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82))
    return { summary: '비', emoji: '🌧️' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86)
    return { summary: '눈', emoji: '🌨️' };
  if (code >= 95) return { summary: '뇌우', emoji: '⛈️' };
  return { summary: '알 수 없음', emoji: '🌡️' };
}

/** 이보다 적으면 약한 비, 많으면 많은 비 (한 시간에 mm) */
const NORMAL_RAIN_MM = 1;
const HEAVY_RAIN_MM = 5;

/** 지금 내리는 양 → 세기. 아직 안 오고 예보만 있으면 약하게 본다 */
export function rainIntensity(
  precipitation: number,
  intervalSeconds: number
): RainIntensity {
  const perHour = (precipitation * 3600) / intervalSeconds;
  if (perHour >= HEAVY_RAIN_MM) return 'heavy';
  return perHour >= NORMAL_RAIN_MM ? 'normal' : 'light';
}

export type WeatherScene = 'snow' | 'rain';

/** 추천·목록 탭에 보여줄 날씨 그림. 화면의 '오늘 눈'·'오늘 비'와 늘 같다. 맑거나 흐리면 null */
export function weatherSceneOf(
  weather: Pick<TodayWeather, 'summary'>
): WeatherScene | null {
  switch (weather.summary) {
    case '눈':
      return 'snow';
    case '비':
    case '이슬비':
    case '뇌우':
      return 'rain';
    default:
      return null;
  }
}

type OpenMeteoResponse = {
  /** precipitation은 앞선 interval초 동안 내린 양(mm) */
  current?: {
    weather_code?: number;
    precipitation?: number;
    interval?: number;
  };
  daily?: {
    precipitation_probability_max?: (number | null)[];
    weather_code?: (number | null)[];
  };
};

export type LatLng = { latitude: number; longitude: number };

/**
 * 가까운 곳끼리 묶는 열쇠 (소수 둘째 자리 ≈ 1km).
 * 같은 동네의 장소들은 날씨를 한 번만 물어본다.
 */
export function weatherKey({ latitude, longitude }: LatLng) {
  return `${latitude.toFixed(2)},${longitude.toFixed(2)}`;
}

/** 한 번 물어볼 때 기다리는 시간. 넘으면 끊고 한 번 더 물어본다 */
const ATTEMPT_TIMEOUT_MS = 6000;

/** 서버가 답은 했지만 거절한 것 (다시 물어봐도 같다) */
class WeatherHttpError extends Error {}

async function requestOnce<T>(url: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ATTEMPT_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new WeatherHttpError(`weather ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Open-Meteo 예보를 받는다. 연결이 끊기거나 오래 걸리면 한 번 더 물어본다.
 * 앱으로 막 돌아왔을 때 끊어진 연결을 다시 쓰다가 실패하는 일이 잦은데(특히 안드로이드), 다시 물으면 대개 된다.
 */
export async function fetchOpenMeteo<T>(params: URLSearchParams): Promise<T> {
  const url = `https://api.open-meteo.com/v1/forecast?${params}`;
  try {
    return await requestOnce<T>(url);
  } catch (e) {
    if (e instanceof WeatherHttpError) throw e;
    return requestOnce<T>(url);
  }
}

/** 한 곳의 오늘 날씨 */
export async function fetchTodayWeather(
  latitude: number,
  longitude: number
): Promise<TodayWeather> {
  const [weather] = await fetchTodayWeatherMany([{ latitude, longitude }]);
  return weather;
}

/** 여러 곳의 오늘 날씨를 한 번에 (돌려주는 순서 = 넣은 순서) */
export async function fetchTodayWeatherMany(
  points: LatLng[]
): Promise<TodayWeather[]> {
  if (points.length === 0) return [];
  const params = new URLSearchParams({
    latitude: points.map((p) => p.latitude.toFixed(3)).join(','),
    longitude: points.map((p) => p.longitude.toFixed(3)).join(','),
    current: 'weather_code,precipitation',
    daily: 'precipitation_probability_max,weather_code',
    timezone: 'auto',
    forecast_days: '1',
  });
  // 한 곳이면 객체, 여러 곳이면 배열로 온다
  const data = await fetchOpenMeteo<OpenMeteoResponse | OpenMeteoResponse[]>(
    params
  );
  return (Array.isArray(data) ? data : [data]).map(toTodayWeather);
}

function toTodayWeather(data: OpenMeteoResponse): TodayWeather {
  const currentCode = data.current?.weather_code ?? 0;
  const currentRain = data.current?.precipitation ?? 0;
  const rainChance = data.daily?.precipitation_probability_max?.[0] ?? 0;
  const dailyCode = data.daily?.weather_code?.[0] ?? currentCode;

  const isRainy =
    rainChance >= RAIN_CHANCE_THRESHOLD ||
    currentRain > 0 ||
    WET_CODES.has(currentCode);

  // 지금 비가 오면 지금 날씨를, 아니면 오늘 하루 날씨를 보여준다
  const { summary, emoji } = describe(
    WET_CODES.has(currentCode) ? currentCode : dailyCode
  );

  return {
    rainChance,
    currentCode,
    isRainy,
    intensity: rainIntensity(currentRain, data.current?.interval || 900),
    summary,
    emoji,
  };
}
