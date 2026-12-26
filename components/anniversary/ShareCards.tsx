/**
 * 기념일 자랑 카드 (한 해 리포트와 같은 모양): A 폴라로이드 표지, B 지난 기념일 여정.
 * 저장한 이미지가 늘 같게 다크 모드와 상관없이 색을 직접 준다. 폭 250 기준으로 그려서 늘린다.
 */
import dayjs from 'dayjs';
import type { ReactNode } from 'react';
import { Text as RNText, View, type TextStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Icon } from '@/components/atoms';
import { PhotoImage } from '@/components/bucket/DonePhoto';
import { Motion, useCountUp } from '@/components/bucket/report/Motion';
import { ANNIVERSARY_STYLE } from '@/constants/anniversaryStyle';
import { fontStyle, type FontWeight } from '@/constants/fonts';
import { dday } from '@/lib/anniversary/dates';
import { bigNumber, type JourneyStop } from '@/lib/anniversary/shareCard';
import type { Anniversary, AnniversaryKind } from '@/lib/anniversary/types';
import type { RecordPhoto } from '@/lib/bucket/types';

const WHITE = '#FFFFFF';
const INK = '#191F28';
const GOLD = '#FFD84D';
const FILL = { width: '100%', height: '100%', aspectRatio: undefined } as const;

/** 종류마다 카드 바탕(진한 색)과 여정 카드의 연한 바탕·글자색 */
export const SHARE_COLOR: Record<
  AnniversaryKind,
  { strong: string; soft: string; ink: string; line: string }
> = {
  couple: {
    strong: '#E8507A',
    soft: '#FFF1F5',
    ink: '#B4234F',
    line: '#F4A3BC',
  },
  wedding: {
    strong: '#8B6CF6',
    soft: '#F3EFFF',
    ink: '#5B3FD1',
    line: '#C4B5FD',
  },
  birthday: {
    strong: '#FF8A3D',
    soft: '#FFF4EA',
    ink: '#C2540A',
    line: '#FDBA8C',
  },
  trip: { strong: '#3182F6', soft: '#EDF5FF', ink: '#1B64DA', line: '#9CC3FA' },
  meet: { strong: '#14A38B', soft: '#E9F8F4', ink: '#0B7A67', line: '#8DDCCB' },
  custom: {
    strong: '#4E5968',
    soft: '#F2F4F6',
    ink: '#333D4B',
    line: '#B0B8C1',
  },
};

export type ShareCardKey = 'cover' | 'journey';

export type ShareCardProps = {
  anniversary: Anniversary;
  today: string;
  photos: RecordPhoto[];
  stops: JourneyStop[];
  spaceName: string | null;
  width: number;
  height: number;
  /** 처음 보일 때 움직인다 */
  active: boolean;
};

/** 바탕색 (카드 밖 테두리·캡처 배경에 쓴다) */
export function shareCardColor(key: ShareCardKey, kind: AnniversaryKind) {
  return key === 'cover' ? SHARE_COLOR[kind].strong : SHARE_COLOR[kind].soft;
}

export function AnniversaryShareCard({
  cardKey,
  ...props
}: ShareCardProps & { cardKey: ShareCardKey }) {
  return cardKey === 'cover' ? <Cover {...props} /> : <Journey {...props} />;
}

function T({
  children,
  size,
  color = INK,
  weight = '700',
  lines,
  align = 'left',
  style,
}: {
  children: ReactNode;
  size: number;
  color?: string;
  weight?: FontWeight;
  lines?: number;
  align?: 'center' | 'left' | 'right';
  style?: TextStyle;
}) {
  return (
    <RNText
      numberOfLines={lines}
      // 카드는 폭에 맞춰 그린 그림이라 휴대폰 글씨 크기 설정을 따르지 않는다 (커지면 겹친다)
      allowFontScaling={false}
      style={{
        ...fontStyle(weight),
        fontSize: size,
        lineHeight: Math.round(size * 1.25),
        color,
        textAlign: align,
        ...style,
      }}
    >
      {children}
    </RNText>
  );
}

/** 폴라로이드 한 장 */
function Polaroid({
  photo,
  size,
  s,
}: {
  photo: RecordPhoto;
  size: number;
  s: (n: number) => number;
}) {
  return (
    <View
      style={{
        width: size,
        height: size + s(11),
        backgroundColor: WHITE,
        padding: s(4),
        paddingBottom: s(14),
        shadowColor: '#000',
        shadowOpacity: 0.25,
        shadowRadius: 8,
        elevation: 4,
      }}
    >
      <View style={{ flex: 1, overflow: 'hidden', backgroundColor: '#EEE' }}>
        <PhotoImage photo={photo} style={FILL} />
      </View>
    </View>
  );
}

/** 사진 자리 (x, y, 크기, 기울기) */
const SCATTER = [
  [10, 12, 96, -8],
  [128, 4, 104, 6],
  [66, 84, 92, 3],
  [158, 104, 80, -5],
  [4, 118, 78, 7],
] as const;

/* ---------------- A. 폴라로이드 표지 ---------------- */

function Cover({
  anniversary,
  today,
  photos,
  spaceName,
  width,
  height,
  active,
}: ShareCardProps) {
  const s = (n: number) => (n * width) / 250;
  const color = SHARE_COLOR[anniversary.kind];
  const { icon } = ANNIVERSARY_STYLE[anniversary.kind];
  const big = bigNumber(anniversary, today);
  const numeric = /^\d+$/.test(big.number);
  const count = useCountUp(numeric ? Number(big.number) : 0, active, 1200);
  // 사진은 위쪽에만 흩어 둔다 (아래는 글자 자리)
  const sy = (n: number) => (n * (height * 0.58 - s(100))) / 200;
  return (
    <View style={{ flex: 1, backgroundColor: color.strong }}>
      {photos.length > 0 ? (
        photos.map((p, i) => {
          const [x, y, w, r] = SCATTER[i];
          return (
            <Motion
              key={p.path ?? p.uri ?? i}
              kind="fall"
              active={active}
              delay={100 + i * 150}
              rotate={r}
              style={{ position: 'absolute', left: s(x), top: sy(y) }}
            >
              <Polaroid photo={p} size={s(w)} s={s} />
            </Motion>
          );
        })
      ) : (
        // 사진이 없으면 종류 아이콘을 크게
        <Motion
          kind="pop"
          active={active}
          delay={200}
          style={{
            position: 'absolute',
            top: height * 0.12,
            alignSelf: 'center',
            width: s(120),
            height: s(120),
            borderRadius: s(60),
            backgroundColor: 'rgba(255,255,255,0.18)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon as={icon} size={s(56)} color={WHITE} strokeWidth={1.75} />
        </Motion>
      )}
      {photos.length > 0 ? (
        <Svg
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
          width="100%"
          height="100%"
        >
          <Defs>
            <LinearGradient id="anniv-cover" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0.38" stopColor={color.strong} stopOpacity={0} />
              <Stop offset="0.64" stopColor={color.strong} stopOpacity={0.94} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#anniv-cover)" />
        </Svg>
      ) : null}
      <View
        style={{
          position: 'absolute',
          left: s(22),
          right: s(22),
          bottom: s(44),
          gap: s(2),
        }}
      >
        <Motion kind="rise" active={active} delay={900}>
          <T size={s(17)} color={WHITE} weight="700" lines={1}>
            {big.above}
          </T>
        </Motion>
        <Motion
          kind="rise"
          active={active}
          delay={1050}
          style={{ flexDirection: 'row', alignItems: 'center', gap: s(8) }}
        >
          <T size={s(46)} color={WHITE} weight="900" lines={1}>
            {numeric ? `${count}${big.unit}` : big.number}
          </T>
          <Motion
            kind="pop"
            active={active}
            delay={2200}
            style={{
              width: s(38),
              height: s(28),
              borderRadius: s(14),
              backgroundColor: GOLD,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon as={icon} size={s(16)} color={INK} strokeWidth={2.5} />
          </Motion>
        </Motion>
        <Motion kind="rise" active={active} delay={1250}>
          <T
            size={s(12)}
            color={WHITE}
            weight="600"
            lines={1}
            style={{ opacity: 0.9 }}
          >
            {big.below}
          </T>
        </Motion>
      </View>
      <Footer spaceName={spaceName} color={WHITE} s={s} active={active} />
    </View>
  );
}

function Footer({
  spaceName,
  color,
  s,
  active,
}: {
  spaceName: string | null;
  color: string;
  s: (n: number) => number;
  active: boolean;
}) {
  return (
    <Motion
      kind="fade"
      active={active}
      delay={1400}
      style={{
        position: 'absolute',
        left: s(22),
        right: s(18),
        bottom: s(16),
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: s(8),
      }}
    >
      <View style={{ flexShrink: 1 }}>
        <T
          size={s(10)}
          color={color}
          weight="600"
          lines={1}
          style={{ opacity: 0.8 }}
        >
          {spaceName ?? ''}
        </T>
      </View>
      <T size={s(10)} color={color} weight="800" style={{ opacity: 0.8 }}>
        DoIt2
      </T>
    </Motion>
  );
}

/* ---------------- B. 지난 기념일 여정 ---------------- */

function Journey({
  anniversary,
  today,
  stops,
  spaceName,
  width,
  active,
}: ShareCardProps) {
  const s = (n: number) => (n * width) / 250;
  const color = SHARE_COLOR[anniversary.kind];
  const big = bigNumber(anniversary, today);
  const numeric = /^\d+$/.test(big.number);
  const headline = numeric ? `${big.number}${big.unit}째` : anniversary.title;
  const thumb = s(40);
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: color.soft,
        paddingHorizontal: s(22),
        paddingTop: s(24),
      }}
    >
      <Motion kind="rise" active={active} delay={0}>
        <T size={s(13)} color={color.ink} weight="700">
          {anniversary.kind === 'couple' || anniversary.kind === 'wedding'
            ? '우리의 여정'
            : `${anniversary.title}의 기록`}
        </T>
      </Motion>
      <Motion kind="rise" active={active} delay={120}>
        <T size={s(32)} color={color.ink} weight="900" lines={1}>
          {headline}
        </T>
      </Motion>
      <View style={{ flex: 1, justifyContent: 'center', paddingBottom: s(36) }}>
        {/* 점을 잇는 선 */}
        <Motion
          kind="grow"
          active={active}
          delay={300}
          style={{
            position: 'absolute',
            left: s(7),
            top: s(16),
            bottom: s(52),
            width: s(2),
            backgroundColor: color.line,
          }}
        />
        <View style={{ gap: s(12) }}>
          {stops.map((stop, i) => {
            const end = !!stop.end;
            const delay = 400 + i * 260;
            return (
              <View
                key={stop.date}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: s(10),
                  minHeight: thumb + s(4),
                }}
              >
                <Motion
                  kind="pop"
                  active={active}
                  delay={delay}
                  style={{
                    width: s(16),
                    alignItems: 'center',
                  }}
                >
                  <View
                    style={{
                      width: end ? s(16) : s(11),
                      height: end ? s(16) : s(11),
                      borderRadius: s(8),
                      backgroundColor: end ? color.strong : color.line,
                      borderWidth: end ? s(3) : 0,
                      borderColor: WHITE,
                    }}
                  />
                </Motion>
                <Motion
                  kind="rise"
                  active={active}
                  delay={delay + 80}
                  style={{ flex: 1, gap: s(1) }}
                >
                  <T
                    size={s(end ? 14 : 12)}
                    color={color.ink}
                    weight={end ? '800' : '700'}
                    lines={1}
                  >
                    {stop.end === 'today'
                      ? `오늘 · ${stop.label}`
                      : `${stop.label} · ${dayjs(stop.date).format('YY.M.D')}`}
                  </T>
                  <T
                    size={s(10)}
                    color={color.ink}
                    weight="500"
                    lines={1}
                    style={{ opacity: 0.75 }}
                  >
                    {stop.title ?? dayjs(stop.date).format('YYYY.M.D (dd)')}
                  </T>
                </Motion>
                {stop.photo ? (
                  <Motion
                    kind="fall"
                    active={active}
                    delay={delay + 160}
                    rotate={i % 2 === 0 ? 5 : -4}
                  >
                    <Polaroid
                      photo={stop.photo}
                      size={thumb}
                      s={(n) => s(n) * 0.5}
                    />
                  </Motion>
                ) : end ? (
                  <Motion
                    kind="pop"
                    active={active}
                    delay={delay + 200}
                    style={{
                      borderRadius: s(12),
                      backgroundColor: GOLD,
                      paddingHorizontal: s(9),
                      paddingVertical: s(4),
                    }}
                  >
                    <T size={s(11)} color={INK} weight="800">
                      {dday(stop.date, today)}
                    </T>
                  </Motion>
                ) : null}
              </View>
            );
          })}
        </View>
      </View>
      <Footer spaceName={spaceName} color={color.ink} s={s} active={active} />
    </View>
  );
}
