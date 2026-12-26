import { BlurTargetView, BlurView } from 'expo-blur';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
  type RefObject,
} from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';

import { useThemeMode } from '@/contexts/ThemeModeContext';
import { useSurface } from '@/hooks/useSurface';

type Target = RefObject<ComponentRef<typeof View> | null>;

/**
 * 안드로이드는 흐릴 화면을 BlurTargetView로 감싸고 그 ref를 BlurView에 알려야 흐려진다.
 * 탭 화면마다 감싼 ref를 탭 이름으로 모아 두고, 탭바는 지금 탭의 것을 쓴다.
 */
type Targets = {
  get: (key: string) => Target | undefined;
  set: (key: string, target: Target | undefined) => void;
};
const BlurTargetsContext = createContext<Targets | null>(null);

/** 안드로이드 12(SDK 31) 미만은 흐림이 스크롤을 느리게 해서 반투명으로 둔다 */
const androidBlur = Platform.OS === 'android' && Number(Platform.Version) >= 31;

export function BlurTargetsProvider({ children }: { children: ReactNode }) {
  const [map, setMap] = useState<Record<string, Target>>({});
  const set = useCallback((key: string, target: Target | undefined) => {
    setMap((prev) => {
      if (prev[key] === target) return prev;
      const next = { ...prev };
      if (target) next[key] = target;
      else delete next[key];
      return next;
    });
  }, []);
  const value = useMemo<Targets>(
    () => ({ get: (k) => map[k], set }),
    [map, set]
  );
  return (
    <BlurTargetsContext.Provider value={value}>
      {children}
    </BlurTargetsContext.Provider>
  );
}

/** 탭 화면 하나를 감싼다. 안드로이드에서 탭바가 이 화면을 흐린다 */
export function BlurTargetScreen({
  routeKey,
  children,
}: {
  routeKey: string;
  children: ReactNode;
}) {
  const targets = useContext(BlurTargetsContext);
  const ref = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (!androidBlur || !targets) return;
    targets.set(routeKey, ref);
    return () => targets.set(routeKey, undefined);
    // targets는 map이 바뀔 때마다 새로 만들어져서 set만 본다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey, targets?.set]);
  if (!androidBlur) return <>{children}</>;
  return (
    <BlurTargetView ref={ref} style={styles.fill}>
      {children}
    </BlurTargetView>
  );
}

export function useBlurTarget(routeKey: string | undefined) {
  const targets = useContext(BlurTargetsContext);
  return routeKey ? targets?.get(routeKey) : undefined;
}

/**
 * 흐린 유리 바탕. 부모 모양(radius)대로 잘라 뒤에 깐다.
 * 흐림이 안 되는 곳(오래된 안드로이드, 흐릴 화면을 모르는 안드로이드)은 지금까지의 반투명 색.
 */
export function GlassBackground({
  radius,
  target,
  solid = false,
}: {
  radius: number;
  /** 안드로이드에서 흐릴 화면. 없으면 안드로이드는 반투명으로 */
  target?: Target;
  /** 어두운 배경 위처럼 비치면 안 될 때 */
  solid?: boolean;
}) {
  const dark = useThemeMode().colorScheme === 'dark';
  const surface = useSurface();
  const blur =
    !solid && (Platform.OS !== 'android' || (androidBlur && !!target?.current));
  const shape: ViewStyle = { borderRadius: radius, overflow: 'hidden' };

  if (!blur)
    return (
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          shape,
          { backgroundColor: `${surface.card}${solid ? '' : 'DB'}` },
        ]}
      />
    );
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, shape]}>
      <BlurView
        intensity={dark ? 40 : 50}
        tint={dark ? 'dark' : 'light'}
        blurMethod="dimezisBlurViewSdk31Plus"
        blurTarget={target}
        style={StyleSheet.absoluteFill}
      />
      {/* 흐림 위에 테마 바탕색을 옅게. 흐림만으로는 글자가 바탕과 섞여 보인다 */}
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: `${surface.card}80` },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
