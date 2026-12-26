import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { create } from 'zustand';

import { isNetworkError } from '@/lib/connection';
import { reportError } from '@/lib/errorReport';
import { locationStep } from '@/lib/locationPermission';
import {
  fetchTodayWeather,
  type LatLng,
  type TodayWeather,
} from '@/lib/weather';

/** 이 시간 안에 잡힌 위치면 다시 찾지 않고 쓴다 */
const LAST_POSITION_MAX_AGE_MS = 30 * 60 * 1000;
/** 앱으로 돌아왔을 때 날씨를 받은 지 이만큼 지났으면 새로 받는다 */
const WEATHER_STALE_MS = 30 * 60 * 1000;
/** 위치 찾기가 이보다 오래 걸리면 실패로 본다 ('확인하고 있어요'에 멈춰 있지 않게) */
const LOCATION_TIMEOUT_MS = 10000;
/** 마지막으로 날씨를 본 동네 (이 폰에만 둔다, ≈1km 단위) */
const SAVED_POSITION_KEY = 'doit2-weather-position';

function withTimeout<T>(promise: Promise<T>, ms: number) {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('timeout')), ms)
    ),
  ]);
}

export type WeatherState =
  | { status: 'loading' }
  /** 아직 위치를 물어보지 않았다 (버튼을 누르면 묻는다) */
  | { status: 'ask' }
  | { status: 'denied' }
  /** reason: 내 위치를 못 찾았는지(location), 날씨를 못 받았는지(weather) */
  | { status: 'error'; reason: 'location' | 'weather' }
  | { status: 'ready'; weather: TodayWeather };

/** 찾은 위치를 동네 단위로 줄여 적어 둔다 (다음에 위치를 못 찾을 때 쓴다) */
function remember(coords: LatLng): LatLng {
  const position = {
    latitude: Number(coords.latitude.toFixed(2)),
    longitude: Number(coords.longitude.toFixed(2)),
  };
  void AsyncStorage.setItem(SAVED_POSITION_KEY, JSON.stringify(position)).catch(
    () => {}
  );
  return position;
}

async function readSavedPosition(): Promise<LatLng | null> {
  try {
    const raw = await AsyncStorage.getItem(SAVED_POSITION_KEY);
    const saved = raw ? (JSON.parse(raw) as Partial<LatLng>) : null;
    return typeof saved?.latitude === 'number' &&
      typeof saved.longitude === 'number'
      ? { latitude: saved.latitude, longitude: saved.longitude }
      : null;
  } catch {
    return null;
  }
}

/**
 * 날씨에 쓸 대략적인 내 위치. 못 찾으면 null.
 * 최근에 잡힌 위치 → 새로 찾기 → 오래됐더라도 폰이 마지막으로 잡은 위치 → 지난번에 날씨를 본 동네 순서로 본다.
 * 실내이거나 위치 서비스가 막 켜진 폰은 새로 찾기가 오래 걸리거나 실패하는데,
 * 날씨는 어제 있던 동네 기준이어도 거의 같아서 오래된 위치라도 쓰는 편이 낫다.
 */
async function findPosition(): Promise<LatLng | null> {
  let failure: unknown;
  try {
    const recent = await Location.getLastKnownPositionAsync({
      maxAge: LAST_POSITION_MAX_AGE_MS,
    });
    if (recent) return remember(recent.coords);
    // 안드로이드의 Low(저전력)는 기지국만 써서 위치가 아예 안 잡히는 폰이 있다. Balanced는 와이파이도 써서 금방 잡힌다
    const current = await withTimeout(
      Location.getCurrentPositionAsync({
        accuracy:
          Platform.OS === 'android'
            ? Location.Accuracy.Balanced
            : Location.Accuracy.Low,
      }),
      LOCATION_TIMEOUT_MS
    );
    return remember(current.coords);
  } catch (e) {
    failure = e;
  }
  const last = await Location.getLastKnownPositionAsync().catch(() => null);
  if (last) return remember(last.coords);
  const saved = await readSavedPosition();
  if (saved) return saved;
  // 대신 쓸 위치도 없어서 화면에 '못 찾았어요'가 뜰 때만 남긴다
  void reportError('alert', failure, '오늘 날씨: 위치 찾기');
  return null;
}

/**
 * 위치 권한 → 현재 위치 → 오늘 날씨.
 * ask일 때만 권한을 묻는다. 아니면 묻지 않고 'ask' 상태로 둔다 (이유를 알기 전에 창이 뜨지 않게).
 */
async function loadWeather(
  ask: boolean,
  onGranted: () => void
): Promise<WeatherState> {
  let step: ReturnType<typeof locationStep>;
  try {
    step = locationStep(await Location.getForegroundPermissionsAsync());
    if (step === 'ask' && ask) {
      step = locationStep(await Location.requestForegroundPermissionsAsync());
    }
  } catch (e) {
    void reportError('alert', e, '오늘 날씨: 위치 권한');
    return { status: 'error', reason: 'location' };
  }
  if (step !== 'go') return { status: step };
  onGranted();

  const position = await findPosition();
  if (!position) return { status: 'error', reason: 'location' };

  try {
    // 오래 걸리면 fetchTodayWeather가 스스로 끊고 한 번 더 물어본다
    const weather = await fetchTodayWeather(
      position.latitude,
      position.longitude
    );
    return { status: 'ready', weather };
  } catch (e) {
    // 인터넷 문제는 너무 흔하고 앱 잘못이 아니라서 남기지 않는다
    if (!isNetworkError(e))
      void reportError('alert', e, '오늘 날씨: 날씨 받기');
    return { status: 'error', reason: 'weather' };
  }
}

/** 화면끼리 같이 쓰는 날씨. 탭마다 위치와 날씨를 따로 묻지 않게 한 곳에 둔다 */
const useWeather = create<{ state: WeatherState }>(() => ({
  state: { status: 'loading' },
}));
const setState = (state: WeatherState) => useWeather.setState({ state });

/** 마지막으로 날씨를 받은(받으려 한) 시각 */
let loadedAt = 0;
/** 날씨를 받는 중인 요청 수 */
let loading = 0;
/** '날씨 켜기'를 눌러 권한을 묻고 날씨를 받는 중 */
let asking = false;

/**
 * 날씨를 받아서 바꾼다 (받는 동안은 지금 보이는 날씨를 그대로 둔다).
 * 이미 날씨가 보이는데 이번에 실패하면 예전 날씨를 그대로 둔다.
 */
async function fetchAndApply(ask = false) {
  loadedAt = Date.now();
  loading += 1;
  try {
    const next = await loadWeather(ask, () => {
      // 막 허용했으면 위치를 찾는 동안 '확인하고 있어요'로 바꿔 눌린 걸 알려준다
      const { status } = useWeather.getState().state;
      if (status === 'ask' || status === 'denied')
        setState({ status: 'loading' });
    });
    if (
      next.status === 'error' &&
      useWeather.getState().state.status === 'ready'
    )
      return;
    setState(next);
  } finally {
    loading -= 1;
  }
}

const isStale = () => Date.now() - loadedAt > WEATHER_STALE_MS;

/** '다시 시도' 버튼: 불러오는 중으로 바꾸고 다시 받는다 */
function reload() {
  setState({ status: 'loading' });
  void fetchAndApply();
}

/** '날씨 켜기' 버튼: 이때만 위치 권한을 묻는다 */
function turnOn() {
  if (asking) return;
  asking = true;
  void fetchAndApply(true).finally(() => {
    asking = false;
  });
}

/**
 * 지금 위치의 오늘 날씨. 위치 권한이 없으면 'ask'나 'denied' (저절로 묻지는 않는다).
 * 이 훅을 쓰는 화면이 처음 열릴 때 받고, 앱으로 돌아왔을 때 30분이 지났거나
 * 지난번에 못 받았으면(권한 거부·오류) 다시 받는다.
 */
export function useTodayWeather() {
  const state = useWeather((s) => s.state);

  useEffect(() => {
    if (loading === 0 && isStale()) void fetchAndApply();

    const sub = AppState.addEventListener('change', (appState) => {
      // 권한 창이 닫힐 때도 여기로 온다. 묻는 중이면 그쪽이 이어서 받는다
      // 여러 화면이 쓰고 있어도 한 번만 받는다
      if (appState !== 'active' || asking || loading > 0) return;
      const { status } = useWeather.getState().state;
      const failed =
        status === 'ask' || status === 'denied' || status === 'error';
      if (failed || isStale()) void fetchAndApply();
    });
    return () => sub.remove();
  }, []);

  return { state, reload, turnOn };
}
