import {
  memo,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from 'react';
import { View } from 'react-native';
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';
import {
  cancelAnimation,
  Easing,
  useAnimatedReaction,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';

import { MapLayer, type AreaVisit } from '@/components/bucket/MapLayer';
import type { MapPoint } from '@/lib/korea/regions';
import {
  fitCamera,
  KOREA,
  MAX_K,
  type Camera,
  type Focus,
  type View as Size,
} from '@/lib/korea/zoom';

/**
 * 움직이는 중에는 이만큼 커지거나 작아져야 새로 그린다. 멈추면 늘 또렷하게 다시 그린다.
 * 작아질 때는 가장자리가 비지 않게 더 일찍 (MapLayer의 MARGIN만큼 넓게 그려 둔다)
 */
const REDRAW_IN = 2;
const REDRAW_OUT = 0.72;
/** 새 층의 사진이 뜰 때까지 앞 층을 남겨 둔다 */
const OVERLAP_MS = 220;
const FLY_MS = 420;
/** 멈췄을 때 배율이 이만큼도 안 바뀌었으면 그대로 둔다 */
const SAME = 0.08;

export type ZoomMapRef = { flyTo: (camera: Camera) => void };

type ZoomMapProps = {
  ref?: Ref<ZoomMapRef>;
  view: Size;
  visits: Map<string, AreaVisit>;
  /** 땅을 눌렀을 때. camera: 누를 때 보던 자리 */
  onPress: (point: MapPoint, camera: Camera) => void;
  /** 보는 자리가 바뀌었을 때. 보고 있는 곳을 돌려준다. byHand: 손가락으로 움직였는지 */
  onMove: (camera: Camera, byHand: boolean) => Focus;
};

type Layer = { id: number; camera: Camera; focus: Focus };

const samePlace = (a: Focus, b: Focus) =>
  a?.region.name === b?.region.name && a?.city?.id === b?.city?.id;

/**
 * 두 손가락으로 키우고 한 손가락으로 옮기는 우리나라 지도.
 * 다시 렌더링되면 하던 손동작이 끊긴다. 그래서 그림은 Layers가 따로 들고,
 * 부르는 쪽은 onPress·onMove를 바뀌지 않는 함수로 넘겨야 한다
 */
export const ZoomMap = memo(function ZoomMap({
  ref,
  view,
  visits,
  onPress,
  onMove,
}: ZoomMapProps) {
  const home = fitCamera(KOREA, view);
  const minK = home.k;
  const x = useSharedValue(home.x);
  const y = useSharedValue(home.y);
  const k = useSharedValue(home.k);
  // 마지막으로 그린 자리
  const drawnX = useSharedValue(home.x);
  const drawnY = useSharedValue(home.y);
  const drawnK = useSharedValue(home.k);
  // 갈 곳의 그림을 미리 깔아 두고 날아가는 중. 이때는 새로 그리지 않는다
  const flying = useSharedValue(false);
  // 날아가는 동안 앞 그림이 얼마나 남았는지
  const fade = useSharedValue(1);
  // 벌리기 시작할 때 손가락 사이에 있던 곳과 그때 배율
  const anchorX = useSharedValue(0);
  const anchorY = useSharedValue(0);
  const startK = useSharedValue(home.k);
  const startScale = useSharedValue(1);
  const layers = useRef<LayersRef>(null);

  const markDrawn = (cx: number, cy: number, ck: number) => {
    'worklet';
    drawnX.set(cx);
    drawnY.set(cy);
    drawnK.set(ck);
  };

  const drawnFocus = useRef<Focus>(null);
  /** near: 지금 그림으로도 충분하다. 보고 있는 곳이 바뀌었을 때만 새로 그린다 */
  const draw = (cx: number, cy: number, ck: number, near: boolean) => {
    const camera = { x: cx, y: cy, k: ck };
    const focus = onMove(camera, true);
    if (near) {
      if (samePlace(focus, drawnFocus.current)) return;
      scheduleOnUI(markDrawn, cx, cy, ck);
    }
    drawnFocus.current = focus;
    layers.current?.push(camera, focus, false);
  };

  const panned = () => {
    'worklet';
    return (
      Math.abs(x.get() - drawnX.get()) * k.get() > view.width * 0.2 ||
      Math.abs(y.get() - drawnY.get()) * k.get() > view.height * 0.2
    );
  };

  const settle = () => {
    'worklet';
    const near = !panned() && Math.abs(k.get() / drawnK.get() - 1) < SAME;
    if (!near) markDrawn(x.get(), y.get(), k.get());
    scheduleOnRN(draw, x.get(), y.get(), k.get(), near);
  };

  // 움직이는 중에도 많이 달라지면 새로 그린다
  useAnimatedReaction(
    () => {
      if (flying.get()) return false;
      const ratio = k.get() / drawnK.get();
      return ratio > REDRAW_IN || ratio < REDRAW_OUT || panned();
    },
    (far) => {
      if (far) settle();
    }
  );

  const hold = () => {
    'worklet';
    cancelAnimation(x);
    cancelAnimation(y);
    cancelAnimation(k);
    flying.set(false);
  };
  /** 우리나라 밖으로 벗어나지 않게. 다 줄이면 저절로 가운데로 돌아온다 */
  const moveTo = (nx: number, ny: number) => {
    'worklet';
    const loose = 1 - minK / k.get();
    const dx = (KOREA.w / 2) * loose;
    const dy = (KOREA.h / 2) * loose;
    x.set(Math.min(home.x + dx, Math.max(home.x - dx, nx)));
    y.set(Math.min(home.y + dy, Math.max(home.y - dy, ny)));
  };

  const pinch = usePinchGesture({
    onActivate: (e) => {
      'worklet';
      hold();
      anchorX.set(x.get() + (e.focalX - view.width / 2) / k.get());
      anchorY.set(y.get() + (e.focalY - view.height / 2) / k.get());
      startK.set(k.get());
      startScale.set(e.scale);
    },
    onUpdate: (e) => {
      'worklet';
      // 손가락 하나를 먼저 떼면 가운데 점이 튄다
      if (e.numberOfPointers < 2) return;
      const next = Math.min(
        MAX_K,
        Math.max(minK, (startK.get() * e.scale) / startScale.get())
      );
      // 키울수록 손가락 사이에 있던 곳이 화면 가운데로 온다.
      // 구석의 서울을 벌려도 가운데 있는 경기가 아니라 서울로 들어가게
      const pull = Math.min(1, Math.sqrt(startK.get() / next));
      k.set(next);
      moveTo(
        anchorX.get() - ((e.focalX - view.width / 2) * pull) / next,
        anchorY.get() - ((e.focalY - view.height / 2) * pull) / next
      );
    },
    onDeactivate: () => {
      'worklet';
      settle();
    },
  });

  const pan = usePanGesture({
    maxPointers: 1,
    onActivate: () => {
      'worklet';
      hold();
    },
    onUpdate: (e) => {
      'worklet';
      moveTo(x.get() - e.changeX / k.get(), y.get() - e.changeY / k.get());
    },
    onDeactivate: () => {
      'worklet';
      settle();
    },
  });

  const press = (px: number, py: number, cx: number, cy: number, ck: number) =>
    onPress(
      {
        x: cx + (px - view.width / 2) / ck,
        y: cy + (py - view.height / 2) / ck,
      },
      { x: cx, y: cy, k: ck }
    );
  const tap = useTapGesture({
    maxDistance: 10,
    onActivate: (e) => {
      'worklet';
      scheduleOnRN(press, e.x, e.y, x.get(), y.get(), k.get());
    },
  });

  const gesture = useSimultaneousGestures(pinch, pan, tap);

  useImperativeHandle(ref, () => ({
    flyTo: (to) => {
      const start = () => {
        'worklet';
        // 그사이 손을 댔으면 손가락을 따른다
        if (!flying.get()) return;
        const how = { duration: FLY_MS, easing: Easing.inOut(Easing.cubic) };
        // 물러날 때는 앞 그림의 네모난 가장자리가 보이기 전에 덮는다
        const cover = to.k <= k.get() * 1.02 ? 0.35 : 0.6;
        fade.set(withTiming(0, { duration: FLY_MS * cover }));
        x.set(withTiming(to.x, how));
        y.set(withTiming(to.y, how));
        k.set(
          withTiming(to.k, how, (done) => {
            'worklet';
            if (done) flying.set(false);
          })
        );
      };
      // 갈 곳의 그림을 먼저 밑에 깔고 나서 움직인다. 날면서 그리면 끊긴다
      flying.set(true);
      fade.set(1);
      scheduleOnUI(markDrawn, to.x, to.y, to.k);
      const focus = onMove(to, false);
      drawnFocus.current = focus;
      layers.current?.push(to, focus, true);
      requestAnimationFrame(() =>
        requestAnimationFrame(() => scheduleOnUI(start))
      );
    },
  }));

  return (
    <GestureHandlerRootView style={view}>
      <GestureDetector gesture={gesture}>
        <View
          accessibilityLabel="다녀온 곳 색칠 지도. 두 손가락으로 키우고, 지역을 누르면 다가가요"
          style={view}
          className="overflow-hidden"
          collapsable={false}
        >
          <Layers
            ref={layers}
            home={home}
            view={view}
            visits={visits}
            x={x}
            y={y}
            k={k}
            fade={fade}
          />
        </View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
});

type LayersRef = {
  /** fly: 날아가기 전에 갈 곳을 미리 까는 것 */
  push: (camera: Camera, focus: Focus, fly: boolean) => void;
};

/** 지금 그림과, 새 그림으로 바뀌는 동안 남겨 두는 앞 그림 */
function Layers({
  ref,
  home,
  view,
  visits,
  x,
  y,
  k,
  fade,
}: {
  ref: Ref<LayersRef>;
  home: Camera;
  view: Size;
  visits: Map<string, AreaVisit>;
  x: SharedValue<number>;
  y: SharedValue<number>;
  k: SharedValue<number>;
  fade: SharedValue<number>;
}) {
  const [fly, setFly] = useState(false);
  const [layers, setLayers] = useState<Layer[]>([
    { id: 0, camera: home, focus: null },
  ]);

  useImperativeHandle(
    ref,
    () => ({
      push: (camera, focus, flight) => {
        setFly(flight);
        setLayers((now) => {
          const last = now[now.length - 1];
          return [...now.slice(-1), { id: last.id + 1, camera, focus }];
        });
      },
    }),
    []
  );

  useEffect(() => {
    if (layers.length < 2) return;
    const timer = setTimeout(
      () => setLayers((now) => now.slice(-1)),
      fly ? FLY_MS + OVERLAP_MS : OVERLAP_MS
    );
    return () => clearTimeout(timer);
  }, [layers, fly]);

  const old = layers.length > 1 ? layers[0] : null;
  const now = layers[layers.length - 1];
  // 다가갈 때는 새 층을 밑에 두고 앞 층을 걷는다. 물러나거나 옮길 때는 새 층이 위로
  // 온다. 앞 층이 위에 있으면 줄어들면서 네모난 가장자리가 보인다
  const over = old !== null && now.camera.k <= old.camera.k * 1.02;
  const order = !old ? [now] : over ? [old, now] : [now, old];
  return order.map((layer, i) => (
    <MapLayer
      key={layer.id}
      camera={layer.camera}
      focus={layer.focus}
      view={view}
      visits={visits}
      x={x}
      y={y}
      k={k}
      fade={fly && i === 1 ? fade : undefined}
      appear={over}
    />
  ));
}
