import { View } from 'react-native';
import Svg, { Circle, G, Line } from 'react-native-svg';

import {
  BULBS,
  ChristmasLights,
  ChristmasTree,
} from '@/components/christmas/ChristmasArt';
import { RECAP_GOLD, type RecapTheme } from '@/lib/bucket/recapTheme';

/** Drawn for a width of 360 */
const WIDTH = 360;
const HEIGHT = 120;

const STARS = [
  [18, 14, 1.4],
  [64, 8, 1],
  [112, 16, 1.5],
  [158, 7, 1.1],
  [196, 20, 1.2],
  [228, 9, 1.5],
  [250, 62, 1.1],
  [346, 74, 1.4],
] as const;

const FIREWORKS = [
  { x: 306, y: 44, r: 27, color: RECAP_GOLD },
  { x: 262, y: 30, r: 14, color: BULBS[0] },
  { x: 334, y: 88, r: 12, color: BULBS[3] },
];

/** A quiet night sky with a few fireworks, for the right side of a cover */
function NightSky({ width }: { width: number }) {
  return (
    <Svg
      width={width}
      height={(width * HEIGHT) / WIDTH}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
    >
      {STARS.map(([x, y, r]) => (
        <Circle key={x} cx={x} cy={y} r={r} fill="#FFFFFF" opacity={0.7} />
      ))}
      {FIREWORKS.map(({ x, y, r, color }) => (
        <G key={x}>
          {Array.from({ length: 12 }, (_, i) => {
            const angle = (i * Math.PI) / 6;
            const at = (d: number) => ({
              x: x + Math.cos(angle) * d,
              y: y + Math.sin(angle) * d,
            });
            const from = at(r * 0.35);
            const to = at(r * 0.8);
            const tip = at(r);
            return (
              <G key={i}>
                <Line
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                  stroke={color}
                  strokeWidth={r / 14}
                  strokeLinecap="round"
                  opacity={0.85}
                />
                <Circle cx={tip.x} cy={tip.y} r={r / 16} fill={color} />
              </G>
            );
          })}
        </G>
      ))}
    </Svg>
  );
}

/** Decoration at the top of a recap cover. `width` is the cover's width */
export function RecapArt({
  theme,
  width,
}: {
  theme: RecapTheme;
  width: number;
}) {
  if (theme === 'plain') return null;
  const k = width / WIDTH;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ position: 'absolute', left: 0, right: 0, top: 0 }}
    >
      {theme === 'xmas' ? (
        <>
          <ChristmasLights height={22 * k} />
          <View style={{ position: 'absolute', right: 18 * k, top: 26 * k }}>
            <ChristmasTree size={58 * k} />
          </View>
        </>
      ) : (
        <NightSky width={width} />
      )}
    </View>
  );
}
