import {
  memo,
  useEffect,
  useEffectEvent,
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

import { MapLayer, REACH, type AreaVisit } from '@/components/bucket/MapLayer';
import type { MapPoint } from '@/lib/korea/regions';
import {
  covers,
  fitCamera,
  flight,
  follow,
  KOREA,
  MAX_K,
  reachFor,
  type Camera,
  type Focus,
  type Sheet,
  type View as Size,
} from '@/lib/korea/zoom';

/** 움직이는 중에는 이만큼 커져야 새로 그린다. 멈추면 늘 또렷하게 다시 그린다 */
const REDRAW_IN = 2;
/** 그려 둔 범위를 이만큼 쓰면 끝이 나오기 전에 새로 그린다 (줄일 때는 더 일찍) */
const NEAR_EDGE = 0.93;
const NEAR_EDGE_OUT = 0.8;
/** 줄이는 중에는 화면의 이만큼을 그려서 끝까지 덜 막히게 */
const REACH_OUT = 3;
/** 새 층을 붙이고 이만큼 뒤에 바꾼다. 그사이 사진이 뜬다 */
const READY_MS = 90;
const READY_FLY_MS = 32;
const FLY_MS = 420;
const BLEND_MS = 130;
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

type Layer = { id: number; camera: Camera; reach: number; focus: Focus };

const samePlace = (a: Focus, b: Focus) =>
  a?.region.name === b?.region.name && a?.city?.id === b?.city?.id;

/**
 * 두 손가락으로 키우고 한 손가락으로 옮기는 우리나라 지도.
 * 손가락이 가리키는 자리(to*)와 화면에 보이는 자리(x·y·k)를 따로 둔다. 그려 둔
 * 그림 밖은 네모난 끝이 보이므로, 보이는 자리는 새 그림이 올 때까지 그 안에 머문다.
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
  // 손가락이 가리키는 자리
  const toX = useSharedValue(home.x);
  const toY = useSharedValue(home.y);
  const toK = useSharedValue(home.k);
  // 지금 화면을 맡은 그림과 다음에 맡을 그림
  const front = useSharedValue<Sheet & { id: number }>({
    ...home,
    id: 0,
    reach: REACH,
  });
  const next = useSharedValue(-1);
  const blend = useSharedValue(0);
  // 새 그림을 기다리는 중. 하나씩만 그려야 빨리 움직여도 밀리지 않는다
  const busy = useSharedValue(false);
  const resting = useSharedValue(true);
  // 날아가는 중이면 갈 곳
  const flyTarget = useSharedValue<Camera | null>(null);
  const flyFrom = useSharedValue<Camera>(home);
  const moving = useSharedValue(false);
  const progress = useSharedValue(0);
  // 나타나는 중인 그림
  const waiting = useSharedValue<(Sheet & { id: number }) | null>(null);
  // 벌리기 시작할 때 손가락 사이에 있던 곳과 그때 배율
  const anchorX = useSharedValue(0);
  const anchorY = useSharedValue(0);
  const startK = useSharedValue(home.k);
  const startScale = useSharedValue(1);
  const layers = useRef<LayersRef>(null);

  const seen = (): Camera => {
    'worklet';
    return { x: x.get(), y: y.get(), k: k.get() };
  };
  const target = (): Camera => {
    'worklet';
    return { x: toX.get(), y: toY.get(), k: toK.get() };
  };
  const see = (c: Camera) => {
    'worklet';
    x.set(c.x);
    y.set(c.y);
    k.set(c.k);
  };
  const aim = (c: Camera) => {
    'worklet';
    toX.set(c.x);
    toY.set(c.y);
    toK.set(c.k);
  };

  const drawnFocus = useRef<Focus>(null);
  const draw = (camera: Camera, reach: number, byHand: boolean) => {
    const focus = onMove(camera, byHand);
    drawnFocus.current = focus;
    layers.current?.push(
      camera,
      reach,
      focus,
      byHand ? READY_MS : READY_FLY_MS
    );
  };
  const ask = (reach: number) => {
    'worklet';
    const to = target();
    busy.set(true);
    // 지금 보이는 곳도 덮어야 바꿀 때 끝이 안 보인다
    scheduleOnRN(draw, to, Math.max(reach, reachFor(to, seen(), view)), true);
  };
  /** 지금 그림으로 충분해도 보고 있는 곳이 바뀌었으면 새로 그린다 */
  const look = (camera: Camera) => {
    if (samePlace(onMove(camera, true), drawnFocus.current)) return;
    scheduleOnUI(() => {
      'worklet';
      if (!busy.get() && !flyTarget.get()) ask(REACH);
    });
  };

  /** 새로 그릴 때가 됐는지 */
  const check = () => {
    'worklet';
    if (busy.get() || flyTarget.get()) return;
    const drawn = front.get();
    const to = target();
    const zoom = to.k / drawn.k;
    const used = reachFor(drawn, to, view) / drawn.reach;
    if (resting.get()) {
      const near =
        drawn.reach < REACH * 1.05 &&
        used < NEAR_EDGE &&
        Math.abs(zoom - 1) < SAME;
      if (near) scheduleOnRN(look, to);
      else ask(REACH);
      return;
    }
    const out = zoom < 0.98;
    if (zoom > REDRAW_IN || used > (out ? NEAR_EDGE_OUT : NEAR_EDGE)) {
      ask(out ? REACH_OUT : REACH);
    }
  };

  const drop = (id: number) => layers.current?.drop(id);
  /** 다음 그림에 화면을 맡긴다 */
  const show = (sheet: Sheet & { id: number }) => {
    'worklet';
    front.set(sheet);
    blend.set(0);
    waiting.set(null);
    busy.set(false);
    scheduleOnRN(drop, sheet.id);
  };

  /** 손가락을 따라간다. 그림이 끝나는 곳에서는 새 그림을 기다린다 */
  const chase = () => {
    'worklet';
    see(follow(front.get(), seen(), target(), view));
    check();
  };

  const land = (to: Camera) => {
    'worklet';
    moving.set(false);
    see(to);
    flyTarget.set(null);
    check();
  };
  const ready = (sheet: Sheet & { id: number }) => {
    'worklet';
    if (sheet.id !== next.get()) return;
    const to = flyTarget.get();
    if (!to) {
      if (covers(sheet, seen(), view)) {
        show(sheet);
        chase();
      } else {
        busy.set(false);
        check();
      }
      return;
    }
    const go = (then: () => void) => {
      'worklet';
      flyFrom.set(seen());
      moving.set(true);
      progress.set(0);
      progress.set(
        withTiming(
          1,
          { duration: FLY_MS, easing: Easing.inOut(Easing.cubic) },
          (done) => {
            'worklet';
            if (done) then();
          }
        )
      );
    };
    const appear = (then: () => void) => {
      'worklet';
      waiting.set(sheet);
      blend.set(
        withTiming(1, { duration: BLEND_MS }, (done) => {
          'worklet';
          if (!done) return;
          show(sheet);
          then();
        })
      );
    };
    // 지금 그림이 갈 곳까지 덮으면 타고 가서 바꾸고, 아니면 먼저 바꾸고 간다
    if (covers(front.get(), to, view)) {
      go(() => {
        'worklet';
        moving.set(false);
        see(to);
        appear(() => {
          'worklet';
          land(to);
        });
      });
    } else {
      appear(() => {
        'worklet';
        go(() => {
          'worklet';
          land(to);
        });
      });
    }
  };
  const expect = (id: number) => {
    'worklet';
    next.set(id);
  };

  useAnimatedReaction(
    () => progress.get(),
    (e) => {
      const to = flyTarget.get();
      if (to && moving.get()) see(flight(flyFrom.get(), to, e));
    }
  );

  /** 날아가던 것을 그 자리에 세운다 */
  const hold = () => {
    'worklet';
    if (flyTarget.get()) {
      const wasMoving = moving.get();
      flyTarget.set(null);
      moving.set(false);
      cancelAnimation(progress);
      cancelAnimation(blend);
      const sheet = waiting.get();
      if (sheet) {
        show(sheet);
      } else if (wasMoving && busy.get()) {
        next.set(-1);
        busy.set(false);
      }
    }
    resting.set(false);
    aim(seen());
  };
  /** 우리나라 밖으로 벗어나지 않게. 다 줄이면 저절로 가운데로 돌아온다 */
  const moveTo = (nx: number, ny: number) => {
    'worklet';
    const loose = 1 - minK / toK.get();
    const dx = (KOREA.w / 2) * loose;
    const dy = (KOREA.h / 2) * loose;
    toX.set(Math.min(home.x + dx, Math.max(home.x - dx, nx)));
    toY.set(Math.min(home.y + dy, Math.max(home.y - dy, ny)));
    chase();
  };
  const release = () => {
    'worklet';
    resting.set(true);
    chase();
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
      const scale = Math.min(
        MAX_K,
        Math.max(minK, (startK.get() * e.scale) / startScale.get())
      );
      // 키울수록 손가락 사이에 있던 곳이 화면 가운데로 온다.
      // 구석의 서울을 벌려도 가운데 있는 경기가 아니라 서울로 들어가게
      const pull = Math.min(1, Math.sqrt(startK.get() / scale));
      toK.set(scale);
      moveTo(
        anchorX.get() - ((e.focalX - view.width / 2) * pull) / scale,
        anchorY.get() - ((e.focalY - view.height / 2) * pull) / scale
      );
    },
    onDeactivate: () => {
      'worklet';
      release();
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
      moveTo(
        toX.get() - e.changeX / toK.get(),
        toY.get() - e.changeY / toK.get()
      );
    },
    onDeactivate: () => {
      'worklet';
      release();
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

  const launch = (to: Camera) => {
    'worklet';
    hold();
    next.set(-1);
    resting.set(true);
    busy.set(true);
    flyTarget.set(to);
    aim(to);
    const reach = covers(front.get(), to, view)
      ? REACH
      : Math.max(REACH, reachFor(to, seen(), view));
    scheduleOnRN(draw, to, reach, false);
  };
  useImperativeHandle(ref, () => ({
    flyTo: (to) => scheduleOnUI(launch, to),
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
            front={front}
            next={next}
            blend={blend}
            onExpect={expect}
            onReady={ready}
          />
        </View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
});

type LayersRef = {
  /** wait: 붙이고 나서 이만큼 뒤에 준비됐다고 알린다 */
  push: (camera: Camera, reach: number, focus: Focus, wait: number) => void;
  /** 이 층이 화면을 맡았으니 그 앞 층들을 치운다 */
  drop: (id: number) => void;
};

/** 화면을 맡은 그림과, 그 위에서 차례를 기다리는 그림 */
function Layers({
  ref,
  home,
  view,
  visits,
  x,
  y,
  k,
  front,
  next,
  blend,
  onExpect,
  onReady,
}: {
  ref: Ref<LayersRef>;
  home: Camera;
  view: Size;
  visits: Map<string, AreaVisit>;
  x: SharedValue<number>;
  y: SharedValue<number>;
  k: SharedValue<number>;
  front: SharedValue<Sheet & { id: number }>;
  next: SharedValue<number>;
  blend: SharedValue<number>;
  onExpect: (id: number) => void;
  onReady: (sheet: Sheet & { id: number }) => void;
}) {
  const lastId = useRef(0);
  const [layers, setLayers] = useState<(Layer & { wait: number })[]>([
    { id: 0, camera: home, reach: REACH, focus: null, wait: 0 },
  ]);

  useImperativeHandle(ref, () => ({
    push: (camera, reach, focus, wait) => {
      const id = (lastId.current += 1);
      scheduleOnUI(onExpect, id);
      setLayers((now) => [...now, { id, camera, reach, focus, wait }]);
    },
    drop: (id) => setLayers((now) => now.filter((l) => l.id >= id)),
  }));

  const newest = layers[layers.length - 1];
  const tell = useEffectEvent((l: Layer) =>
    scheduleOnUI(onReady, { ...l.camera, id: l.id, reach: l.reach })
  );
  useEffect(() => {
    if (newest.id === 0) return;
    const timer = setTimeout(() => tell(newest), newest.wait);
    return () => clearTimeout(timer);
  }, [newest]);

  return layers.map((layer) => (
    <MapLayer
      key={layer.id}
      id={layer.id}
      camera={layer.camera}
      reach={layer.reach}
      focus={layer.focus}
      view={view}
      visits={visits}
      x={x}
      y={y}
      k={k}
      front={front}
      next={next}
      blend={blend}
    />
  ));
}
