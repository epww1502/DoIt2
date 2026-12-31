import Animated, {
  interpolate,
  type SharedValue,
  useAnimatedStyle,
} from 'react-native-reanimated';

import { RECAP_GOLD } from '@/lib/bucket/recapTheme';

/** 색종이가 날렸다가 떨어져 사라지는 시간. burst를 이만큼에 걸쳐 0에서 1로 옮긴다 */
export const CONFETTI_MS = 2200;

const COLORS = [
  RECAP_GOLD,
  '#FF9C93',
  '#7FD8C4',
  '#8FB8FF',
  '#FFF3D0',
  '#F2706A',
];
/** 0~1 사이로 흩어진 수. 번호가 같으면 늘 같다 (그릴 때마다 모양이 바뀌지 않게) */
const scatter = (n: number) => {
  const v = Math.sin(n * 12.9898) * 43758.5453;
  return v - Math.floor(v);
};
/** 색종이: 한 점에서 사방으로 터져 나간다 (바로 아래쪽만 비운다) */
const PIECES = Array.from({ length: 56 }, (_, i) => {
  const angle = (scatter(i + 1) * 2 - 1) * 2.3;
  const reach = 50 + scatter(i + 101) * 190;
  return {
    /** 터져서 닿는 곳 (옆으로, 위로) */
    dx: Math.sin(angle) * reach,
    up: Math.cos(angle) * reach,
    spin: (scatter(i + 201) * 2 - 1) * 900,
    size: 6 + scatter(i + 301) * 5,
    round: i % 4 === 0,
    color: COLORS[i % COLORS.length],
  };
});

/** 가운데 위(top)에서 팡 터지는 색종이. 부모를 덮는 칸 안에 넣는다 */
export function Confetti({
  burst,
  top,
}: {
  burst: SharedValue<number>;
  top: number;
}) {
  return PIECES.map((piece, i) => (
    <Piece key={i} burst={burst} top={top} {...piece} />
  ));
}

/** 솟았다가 빙글빙글 떨어지는 색종이 한 장 */
function Piece({
  burst,
  top,
  dx,
  up,
  spin,
  size,
  round,
  color,
}: (typeof PIECES)[number] & { burst: SharedValue<number>; top: number }) {
  const style = useAnimatedStyle(() => {
    const t = burst.value;
    // 옆으로는 빠르게 나갔다가 느려지고, 위로 솟은 뒤 아래로 떨어진다
    const out = 1 - Math.pow(1 - t, 6);
    return {
      opacity: interpolate(t, [0, 0.01, 0.7, 1], [0, 1, 1, 0], 'clamp'),
      transform: [
        { translateX: dx * out },
        { translateY: -up * out + 460 * t * t },
        { rotate: `${spin * t}deg` },
        // 종이가 뒤집히는 느낌
        { scaleX: Math.cos(t * 14 + dx) },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: '50%',
          top: top - size / 2,
          marginLeft: -size / 2,
          width: size,
          height: round ? size : size * 1.7,
          borderRadius: round ? size / 2 : 1.5,
          backgroundColor: color,
        },
        style,
      ]}
    />
  );
}
