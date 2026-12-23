import { View } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';

/** Solid enough to look the same in light and dark mode */
export const PINE = '#1F5C4A';
export const BULBS = ['#F2635B', '#FFD166', '#7FD1AE', '#8EC5FF'];

const LIGHTS_WIDTH = 320;
const SWAG = 40;

/** A string of small lights along the top edge of a card. Decoration only */
export function ChristmasLights({ height = 20 }: { height?: number }) {
  const swags = LIGHTS_WIDTH / SWAG;
  const wirePath = Array.from(
    { length: swags },
    (_, i) => `Q${i * SWAG + SWAG / 2} 14 ${(i + 1) * SWAG} 2`
  ).join(' ');
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="absolute inset-x-0 top-0"
      style={{ height }}
    >
      <Svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${LIGHTS_WIDTH} 20`}
        preserveAspectRatio="xMidYMin slice"
      >
        <Path
          d={`M0 2 ${wirePath}`}
          stroke="#FFFFFF"
          strokeOpacity={0.45}
          strokeWidth={1.2}
          fill="none"
        />
        {Array.from({ length: swags }, (_, i) => (
          <Circle
            key={i}
            cx={i * SWAG + SWAG / 2}
            cy={11.5}
            r={3.6}
            fill={BULBS[i % BULBS.length]}
          />
        ))}
      </Svg>
    </View>
  );
}

/** A decorated tree */
export function ChristmasTree({ size = 48 }: { size?: number }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={size} height={size} viewBox="0 0 48 48">
        <Rect x={21} y={38} width={6} height={7} rx={1.5} fill="#9A6B4B" />
        <Path d="M24 7 L35 21 H13 Z" fill="#5DBB8A" />
        <Path d="M24 14 L38 30 H10 Z" fill="#4CAB7A" />
        <Path d="M24 22 L41 40 H7 Z" fill="#3D9A6B" />
        <Path
          d="M24 2 l1.8 3.7 4 .6 -2.9 2.8 .7 4 -3.6 -1.9 -3.6 1.9 .7 -4 -2.9 -2.8 4 -.6 Z"
          fill="#FFD166"
        />
        <Circle cx={20} cy={18} r={1.9} fill="#F2635B" />
        <Circle cx={28} cy={25} r={2} fill="#FFD166" />
        <Circle cx={18} cy={27} r={2} fill="#8EC5FF" />
        <Circle cx={24} cy={34} r={2.2} fill="#F2635B" />
        <Circle cx={33} cy={36} r={2} fill="#8EC5FF" />
        <Circle cx={14} cy={36} r={2} fill="#FFD166" />
      </Svg>
    </View>
  );
}

/** One six-armed flake */
export function Snowflake({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {[0, 60, 120].map((angle) => (
        <G key={angle} rotation={angle} origin="12, 12">
          <Line
            x1={12}
            y1={2}
            x2={12}
            y2={22}
            stroke={color}
            strokeWidth={2.2}
            strokeLinecap="round"
          />
          <Path
            d="M9 4.5 L12 7.5 L15 4.5 M9 19.5 L12 16.5 L15 19.5"
            stroke={color}
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </G>
      ))}
    </Svg>
  );
}
