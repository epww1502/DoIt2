import Svg, { Circle, Path } from 'react-native-svg';

import type { Paper } from '@/lib/anniversary/letter';

/** 봉투 그림의 비율과 좌표 (너비 280 기준) */
export const ENVELOPE = { width: 280, height: 190, flap: 120, seal: 96 };

const HEART =
  'M140 107c-15-10-11-20-4-19 2 0 4 2 4 4 0-2 2-4 4-4 7-1 11 9-4 19z';

/** 앞면: 편지지가 이 뒤에서 올라온다 */
export function EnvelopeFront({
  paper,
  width,
}: {
  paper: Paper;
  width: number;
}) {
  const { front, line } = paper.envelope;
  return (
    <Svg
      width={width}
      height={(width * ENVELOPE.height) / ENVELOPE.width}
      viewBox="0 0 280 190"
    >
      <Path
        d="M0 14 124 108q16 11 32 0L280 14V176q0 14-14 14H14q-14 0-14-14z"
        fill={front}
      />
      <Path d="M5 184 108 96M275 184 172 96" stroke={line} strokeWidth={2.5} />
    </Svg>
  );
}

/** 뚜껑. 위쪽 변을 축으로 뒤집으면 열린다. 도장은 닫혀 있을 때만 */
export function EnvelopeFlap({
  paper,
  width,
  seal = true,
}: {
  paper: Paper;
  width: number;
  seal?: boolean;
}) {
  const { flap, line, seal: sealColor } = paper.envelope;
  return (
    <Svg
      width={width}
      height={(width * ENVELOPE.flap) / ENVELOPE.width}
      viewBox="0 0 280 120"
    >
      <Path
        d="M14 1H266q13 0 13 12L156 108q-16 11-32 0L1 13Q1 1 14 1z"
        fill={flap}
        stroke={line}
        strokeWidth={2}
      />
      {seal ? (
        <>
          <Circle cx={140} cy={96} r={20} fill={sealColor} />
          <Path d={HEART} fill="#FFFFFF" />
        </>
      ) : null}
    </Svg>
  );
}

/** 닫힌 봉투 한 장 (고르는 화면, 봉투에 넣어 둔 편지) */
export function ClosedEnvelope({
  paper,
  width,
}: {
  paper: Paper;
  width: number;
}) {
  const { front, flap, line, seal } = paper.envelope;
  return (
    <Svg
      width={width}
      height={(width * ENVELOPE.height) / ENVELOPE.width}
      viewBox="-2 -2 284 194"
    >
      <Path
        d="M14 0H266q14 0 14 14V176q0 14-14 14H14q-14 0-14-14V14Q0 0 14 0z"
        fill={front}
        stroke={line}
        strokeWidth={3}
      />
      <Path d="M5 184 108 96M275 184 172 96" stroke={line} strokeWidth={2.5} />
      <Path
        d="M14 0H266q14 0 14 12L156 108q-16 11-32 0L0 12Q0 0 14 0z"
        fill={flap}
        stroke={line}
        strokeWidth={2.5}
      />
      <Circle cx={140} cy={96} r={20} fill={seal} />
      <Path d={HEART} fill="#FFFFFF" />
    </Svg>
  );
}
