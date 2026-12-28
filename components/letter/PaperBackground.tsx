import { useId, type ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, G, Path, Pattern, Rect } from 'react-native-svg';

import type { Paper, PaperKey } from '@/lib/anniversary/letter';

const HEART = 'M0 6C-9 0-7-6-3-6-1-6 0-4 0-3 0-4 1-6 3-6 7-6 9 0 0 6z';

function Leaf({ x, y, rotate }: { x: number; y: number; rotate: number }) {
  return (
    <G transform={`translate(${x} ${y}) rotate(${rotate})`}>
      <Path d="M0 12C-9 4-6-8 0-13 6-8 9 4 0 12z" fill="#E6F0D9" />
      <Path d="M0 16V-6" stroke="#F1F7EA" strokeWidth={1} />
    </G>
  );
}

/** 되풀이하는 무늬 한 칸. 글 읽기를 방해하지 않게 아주 옅게 둔다 */
const TILES: Partial<Record<PaperKey, { size: number; art: ReactNode }>> = {
  grid: {
    size: 17,
    art: <Path d="M0 .5H17M.5 0V17" stroke="#E8EEF8" strokeWidth={1} />,
  },
  heart: {
    size: 72,
    art: (
      <>
        <Path
          transform="translate(18 18) scale(0.9)"
          d={HEART}
          fill="#FDE2EA"
        />
        <Path
          transform="translate(54 54) scale(0.9)"
          d={HEART}
          fill="#FDE2EA"
        />
      </>
    ),
  },
  leaf: {
    size: 96,
    art: (
      <>
        <Leaf x={24} y={26} rotate={30} />
        <Leaf x={72} y={74} rotate={-40} />
      </>
    ),
  },
  kraft: {
    size: 40,
    art: (
      <Path
        d="M4 9h7M25 6l5 2M14 27l6-1M31 31h4"
        stroke="#DDC8A8"
        strokeWidth={1.2}
      />
    ),
  },
  night: {
    size: 120,
    art: (
      <G fill="#FFF3C4">
        <Circle cx={18} cy={22} r={1.4} opacity={0.32} />
        <Circle cx={64} cy={12} r={1} opacity={0.2} />
        <Circle cx={98} cy={46} r={1.7} opacity={0.28} />
        <Circle cx={40} cy={70} r={1} opacity={0.24} />
        <Circle cx={82} cy={98} r={1.3} opacity={0.32} />
        <Circle cx={12} cy={106} r={1} opacity={0.2} />
      </G>
    ),
  },
};

/** 편지지 바탕과 무늬. 부모를 가득 채운다 */
export function PaperBackground({
  paper,
  unit = 1,
}: {
  paper: Paper;
  /** 무늬 크기 배율 (저장할 그림은 화면과 배율이 다르다) */
  unit?: number;
}) {
  const id = `paper-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const tile = TILES[paper.key];
  return (
    <View
      pointerEvents="none"
      className="absolute inset-0"
      style={{ backgroundColor: paper.bg }}
    >
      {tile ? (
        <Svg width="100%" height="100%">
          <Defs>
            <Pattern
              id={id}
              width={tile.size * unit}
              height={tile.size * unit}
              patternUnits="userSpaceOnUse"
            >
              <G transform={`scale(${unit})`}>{tile.art}</G>
            </Pattern>
          </Defs>
          <Rect width="100%" height="100%" fill={`url(#${id})`} />
        </Svg>
      ) : null}
    </View>
  );
}
