import * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { locationStep } from '@/lib/locationPermission';

/** 이 시간 안에 잡힌 위치면 다시 찾지 않는다. 거리를 재는 거라 날씨보다 짧다 */
const FRESH_MS = 5 * 60 * 1000;
/** 새로 못 찾았을 때 쓸 수 있는 가장 오래된 위치. 더 지나면 다른 곳에 있을 수 있다 */
const FALLBACK_MS = 60 * 60 * 1000;
const TIMEOUT_MS = 10000;

export type MyPosition = {
  /** idle: 아직 안 찾아봄 / ask: 물어볼 수 있음 / denied: 폰 설정에서만 켤 수 있음 */
  status: 'idle' | 'loading' | 'ask' | 'denied' | 'error' | 'ready';
  here: { latitude: number; longitude: number } | null;
};

async function findHere() {
  const recent = await Location.getLastKnownPositionAsync({ maxAge: FRESH_MS });
  if (recent) return recent.coords;
  try {
    const found = await Promise.race([
      Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS)
      ),
    ]);
    return found.coords;
  } catch (e) {
    // 실내처럼 새로 못 찾는 곳이면 조금 지난 위치라도 쓴다
    const last = await Location.getLastKnownPositionAsync({
      maxAge: FALLBACK_MS,
    });
    if (last) return last.coords;
    throw e;
  }
}

/**
 * 거리를 잴 내 위치. 폰에 저장하지도, 서버로 보내지도 않는다.
 * active(거리 조건을 쓰는 중)면 앱으로 돌아왔을 때 다시 찾는다 (그 사이 다른 곳으로 갔을 수 있다)
 */
export function useMyPosition(active: boolean) {
  const [state, setState] = useState<MyPosition>({
    status: 'idle',
    here: null,
  });
  const busy = useRef(false);

  /** ask: 권한이 없으면 묻는다 (버튼을 눌렀을 때만) */
  const locate = useCallback(async (ask = false) => {
    if (busy.current) return;
    busy.current = true;
    try {
      let step = locationStep(await Location.getForegroundPermissionsAsync());
      if (step === 'ask' && ask) {
        step = locationStep(await Location.requestForegroundPermissionsAsync());
      }
      if (step !== 'go') {
        setState({ status: step, here: null });
        return;
      }
      setState((prev) => (prev.here ? prev : { ...prev, status: 'loading' }));
      const { latitude, longitude } = await findHere();
      setState({ status: 'ready', here: { latitude, longitude } });
    } catch {
      // 이미 아는 위치가 있으면 그대로 쓴다
      setState((prev) => (prev.here ? prev : { status: 'error', here: null }));
    } finally {
      busy.current = false;
    }
  }, []);

  useEffect(() => {
    if (!active) return;
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void locate();
    });
    return () => sub.remove();
  }, [active, locate]);

  return { ...state, locate };
}
