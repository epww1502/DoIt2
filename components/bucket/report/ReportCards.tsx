/**
 * 한 해 돌아보기 리포트의 장들. 장마다 판정 한 줄 + 그림 하나, 그림은 우리가 올린 사진으로.
 * 저장한 이미지가 늘 같게 다크 모드와 상관없이 색을 직접 준다.
 * 크기는 폭 250 기준으로 그려서 카드 폭에 맞춰 늘린다.
 */
import dayjs from 'dayjs';
import { Check } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Text as RNText, View, type TextStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Icon } from '@/components/atoms';
import { CategoryIcon } from '@/components/bucket/CategoryIcon';
import { PhotoImage } from '@/components/bucket/DonePhoto';
import { PersonAvatar } from '@/components/space/PersonAvatar';
import { fontStyle, type FontWeight } from '@/constants/fonts';
import {
  monthList,
  ROLE_META,
  STAGE_META,
  type ReportCardKey,
  type ReportPerson,
  type ReportPhoto,
  type YearReport,
} from '@/lib/bucket/yearReport';
import type { BucketItem } from '@/lib/bucket/types';

import { Motion, useCountUp } from './Motion';

const WHITE = '#FFFFFF';
const INK = '#191F28';
const MUTED = '#8B95A1';
const SOFT = '#F2F4F6';
const GOLD = '#FFD84D';
const STAR = '#FFB800';
const OTHER = '#FF8FB1';
const PURPLE = '#8B6CF6';
const GREEN = '#22B45A';
const MATCH_BG = '#E8F4FF';
const MATCH_INK = '#3182F6';
const FILL = { width: '100%', height: '100%', aspectRatio: undefined } as const;

/** 폭 250 기준 크기 → 카드 크기 */
type Scale = (n: number) => number;

export type ReportCardProps = {
  report: YearReport;
  /** 나를 맨 앞에 */
  people: ReportPerson[];
  /** 공간 이름 (셋 이상일 때 '○○에서') */
  spaceName: string | null;
  primary: string;
  width: number;
  height: number;
  /** 지금 보이는 장인지 (처음 보일 때 움직인다) */
  active: boolean;
};

export function ReportCard({
  cardKey,
  ...props
}: { cardKey: ReportCardKey } & ReportCardProps) {
  const s: Scale = (n) => (n * props.width) / 250;
  const p = { ...props, s };
  switch (cardKey) {
    case 'cover':
      return <Cover {...p} />;
    case 'roles':
      return <Roles {...p} />;
    case 'month':
      return <Month {...p} />;
    case 'best':
      return <Best {...p} />;
    case 'area':
      return <Area {...p} />;
    case 'match':
      return <Match {...p} />;
    default:
      return <Share {...p} />;
  }
}

/** 장의 바탕색 (카드 틀이 칠한다) */
export function reportCardColor(
  cardKey: ReportCardKey,
  report: YearReport,
  primary: string
) {
  switch (cardKey) {
    case 'cover':
      return primary;
    case 'month':
      return PURPLE;
    case 'best':
      return report.best?.photo ? INK : GREEN;
    case 'match':
      return MATCH_BG;
    case 'share':
      return '#FF8A5B';
    default:
      return WHITE;
  }
}

type P = ReportCardProps & { s: Scale };

function T({
  children,
  size,
  color = INK,
  weight = '700',
  lines,
  align = 'center',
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
        lineHeight: Math.round(size * 1.28),
        color,
        textAlign: align,
        ...style,
      }}
    >
      {children}
    </RNText>
  );
}

/** 위: 작은 머리말, 가운데: 판정, 아래: 한 줄 */
function Head({
  s,
  active,
  over,
  title,
  line,
  color = INK,
  titleColor,
  titleSize = 34,
}: {
  s: Scale;
  active: boolean;
  over: string;
  title: string;
  line?: string;
  color?: string;
  titleColor?: string;
  titleSize?: number;
}) {
  return (
    <View style={{ paddingTop: s(28), paddingHorizontal: s(18), zIndex: 2 }}>
      <Motion kind="rise" active={active} delay={100}>
        <T size={s(15)} color={color} weight="800">
          {over}
        </T>
      </Motion>
      <Motion
        kind="drop"
        active={active}
        delay={350}
        style={{ marginTop: s(2) }}
      >
        <T
          size={s(titleSize)}
          color={titleColor ?? color}
          weight="900"
          lines={2}
        >
          {title}
        </T>
      </Motion>
      {line ? (
        <Motion
          kind="rise"
          active={active}
          delay={600}
          style={{ marginTop: s(6) }}
        >
          <T
            size={s(12)}
            color={color}
            weight="500"
            lines={2}
            style={{ opacity: 0.9 }}
          >
            {line}
          </T>
        </Motion>
      ) : null}
    </View>
  );
}

function Photo({
  photo,
  item,
  tint,
  radius = 0,
  style,
}: {
  photo: ReportPhoto | null;
  /** 사진이 없을 때 아이콘으로 */
  item?: BucketItem;
  tint: string;
  radius?: number;
  style?: object;
}) {
  return (
    <View
      style={[
        {
          overflow: 'hidden',
          borderRadius: radius,
          backgroundColor: `${tint}26`,
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}
    >
      {photo ? (
        <PhotoImage photo={photo.photo} style={FILL} />
      ) : item ? (
        <CategoryIcon category={item.category} size={28} color={tint} />
      ) : null}
    </View>
  );
}

function Avatar({ person, size }: { person: ReportPerson; size: number }) {
  return <PersonAvatar imagePath={person.avatarPath} size={size} />;
}

/** 위아래로 어둡게 (사진 위 글자가 읽히게) */
function Shade({
  from,
  to,
  top = 0.3,
}: {
  from: number;
  to: number;
  top?: number;
}) {
  return (
    <Svg
      style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
      width="100%"
      height="100%"
    >
      <Defs>
        <LinearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#000" stopOpacity={from} />
          <Stop offset={String(top)} stopColor="#000" stopOpacity={0} />
          <Stop offset="0.55" stopColor="#000" stopOpacity={0} />
          <Stop offset="1" stopColor="#000" stopOpacity={to} />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#shade)" />
    </Svg>
  );
}

const nim = (name: string) => `${name}님`;

/* ---------------- 1. 표지 ---------------- */

/** 폴라로이드 자리 (폭 250, 높이 440 기준): x, y, 폭, 기울기 */
const SCATTER = [
  [8, 14, 96, -8],
  [120, 6, 104, 6],
  [60, 92, 90, 4],
  [150, 108, 92, -5],
  [2, 196, 88, 7],
  [118, 214, 100, -3],
  [180, 24, 78, 10],
  [40, 300, 84, -6],
] as const;

function Cover({ report, people, spaceName, s, height, active, primary }: P) {
  // 사진은 위쪽에만 흩어 둔다 (아래는 글자 자리)
  const sy = (n: number) => (n * (height * 0.6 - s(90))) / 300;
  const photos = report.coverPhotos;
  const together = report.headcount > 1;
  const count = useCountUp(together ? report.days : report.total, active, 1600);
  const who = report.partner
    ? nim(report.partner.name) + '과'
    : people.length > 2
      ? `${spaceName ?? '우리 공간'}에서`
      : '나는';
  return (
    <View style={{ flex: 1 }}>
      {photos.map((p, i) => {
        const [x, y, w, r] = SCATTER[i];
        return (
          <Motion
            key={i}
            kind="fall"
            active={active}
            delay={100 + i * 140}
            rotate={r}
            style={{
              position: 'absolute',
              left: s(x),
              top: sy(y),
              width: s(w),
              height: s(w + 11),
              backgroundColor: WHITE,
              padding: s(5),
              paddingBottom: s(16),
              shadowColor: '#000',
              shadowOpacity: 0.25,
              shadowRadius: 8,
              elevation: 4,
            }}
          >
            <Photo photo={p} tint={WHITE} style={{ flex: 1 }} />
          </Motion>
        );
      })}
      {photos.length ? (
        <Svg
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
          width="100%"
          height="100%"
        >
          <Defs>
            <LinearGradient id="cover" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0.35" stopColor={primary} stopOpacity={0} />
              <Stop offset="0.62" stopColor={primary} stopOpacity={0.92} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#cover)" />
        </Svg>
      ) : null}
      <View
        style={{
          position: 'absolute',
          left: s(22),
          right: s(22),
          bottom: s(60),
          gap: s(2),
        }}
      >
        <Motion kind="rise" active={active} delay={1300}>
          <T size={s(29)} color={WHITE} weight="900" align="left">
            {`${report.year}년`}
          </T>
        </Motion>
        <Motion
          kind="rise"
          active={active}
          delay={1450}
          style={{ flexDirection: 'row', alignItems: 'center', gap: s(6) }}
        >
          {report.partner ? (
            <Avatar person={report.partner} size={s(28)} />
          ) : null}
          <View style={{ flexShrink: 1 }}>
            <T size={s(29)} color={WHITE} weight="900" align="left" lines={1}>
              {who}
            </T>
          </View>
        </Motion>
        <Motion kind="rise" active={active} delay={1600}>
          <T size={s(29)} color={WHITE} weight="900" align="left">
            {together ? `${count}번의 날을` : `${count}개를`}
          </T>
        </Motion>
        <Motion
          kind="rise"
          active={active}
          delay={1750}
          style={{ flexDirection: 'row', alignItems: 'center', gap: s(6) }}
        >
          {report.headcount > 1 ? (
            <T size={s(29)} color={WHITE} weight="900" align="left">
              함께
            </T>
          ) : null}
          <Motion
            kind="pop"
            active={active}
            delay={2000}
            style={{
              width: s(38),
              height: s(28),
              borderRadius: s(14),
              backgroundColor: GOLD,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon as={Check} size={s(18)} color={INK} strokeWidth={3} />
          </Motion>
          <T size={s(29)} color={WHITE} weight="900" align="left">
            {report.headcount > 1 ? '했어요' : '해냈어요'}
          </T>
        </Motion>
      </View>
      <Motion
        kind="rise"
        active={active}
        delay={2100}
        style={{ position: 'absolute', left: 0, right: 0, bottom: s(26) }}
      >
        <T size={s(12)} color={WHITE} weight="600" style={{ opacity: 0.85 }}>
          {`해낸 것 ${report.total}개 · 옆으로 넘겨 봐요 →`}
        </T>
      </Motion>
    </View>
  );
}

/* ---------------- 2. 우리 역할 ---------------- */

/**
 * 장 전체를 카드 높이에 맞춘다. 넘치면 사진·글자·막대를 모두 같은 비율로 줄인다.
 * 처음에는 투명하게 그려 높이만 재고, 맞춘 뒤에 보이며 움직이기 시작한다 (깜빡이지 않게)
 */
function FitBox({
  width,
  height,
  active,
  children,
}: {
  width: number;
  height: number;
  active: boolean;
  children: (active: boolean) => ReactNode;
}) {
  const [natural, setNatural] = useState<number | null>(null);
  const k = natural ? Math.min(1, height / natural) : 1;
  return (
    <View style={{ flex: 1, overflow: 'hidden' }}>
      <View
        onLayout={(e) => {
          const h = Math.ceil(e.nativeEvent.layout.height);
          setNatural((prev) => (prev === h ? prev : h));
        }}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width,
          minHeight: height,
          opacity: natural === null ? 0 : 1,
          transform:
            k < 1 && natural
              ? [{ translateY: (-(1 - k) * natural) / 2 }, { scale: k }]
              : undefined,
        }}
      >
        {children(active && natural !== null)}
      </View>
    </View>
  );
}

function Roles(props: P) {
  return (
    <FitBox width={props.width} height={props.height} active={props.active}>
      {(on) => <RolesBody {...props} active={on} />}
    </FitBox>
  );
}

function RolesBody({ report, people, s, active, primary }: P) {
  const roles = report.roles!;
  const pair = roles.people.length === 2;
  const over = report.partner
    ? `${nim(report.partner.name)}과 나는`
    : `${people.length}명의 우리는`;
  const colorOf = (i: number) => (i === 0 ? primary : OTHER);
  return (
    <View style={{ flexGrow: 1 }}>
      <Head
        s={s}
        active={active}
        over={over}
        title={roles.title}
        line={roles.line}
      />
      {pair ? (
        <View
          style={{
            flexDirection: 'row',
            gap: s(8),
            marginHorizontal: s(14),
            marginTop: s(16),
          }}
        >
          {roles.people.map(({ person, role, photo }, i) => (
            <Motion
              key={person.userId}
              kind="fall"
              active={active}
              delay={800 + i * 200}
              rotate={i === 0 ? -3 : 3}
              style={{
                flex: 1,
                backgroundColor: WHITE,
                borderRadius: s(14),
                padding: s(5),
                shadowColor: '#000',
                shadowOpacity: 0.12,
                shadowRadius: 8,
                elevation: 3,
              }}
            >
              <Photo
                photo={photo}
                tint={colorOf(i)}
                radius={s(10)}
                style={{ height: s(110) }}
              />
              <View
                style={{
                  alignItems: 'center',
                  paddingTop: s(7),
                  paddingBottom: s(4),
                  gap: s(2),
                }}
              >
                <Avatar person={person} size={s(22)} />
                <T size={s(15)} weight="900">
                  {ROLE_META[role].name}
                </T>
                <T size={s(10)} color={MUTED} weight="500" lines={2}>
                  {ROLE_META[role].line}
                </T>
              </View>
            </Motion>
          ))}
        </View>
      ) : (
        <View style={{ marginHorizontal: s(16), marginTop: s(14), gap: s(6) }}>
          {roles.people.slice(0, 6).map(({ person, role }, i) => (
            <Motion
              key={person.userId}
              kind="rise"
              active={active}
              delay={800 + i * 150}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: s(8),
                backgroundColor: SOFT,
                borderRadius: s(12),
                padding: s(8),
              }}
            >
              <Avatar person={person} size={s(26)} />
              <View style={{ flex: 1 }}>
                <T size={s(12)} weight="800" align="left" lines={1}>
                  {person.isMe ? '나' : person.name}
                </T>
                <T
                  size={s(10)}
                  color={MUTED}
                  weight="500"
                  align="left"
                  lines={1}
                >
                  {ROLE_META[role].line}
                </T>
              </View>
              <T
                size={s(13)}
                weight="900"
                color={role === 'together' ? MUTED : primary}
              >
                {ROLE_META[role].name}
              </T>
            </Motion>
          ))}
        </View>
      )}
      {pair ? (
        <View style={{ marginHorizontal: s(16), marginTop: s(14), gap: s(6) }}>
          {roles.stages.map((stage, i) => {
            const [a, b] = stage.counts;
            const share = stage.total ? a / stage.total : 0.5;
            return (
              <Motion
                kind="fade"
                active={active}
                delay={1300 + i * 150}
                key={stage.key}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: s(6),
                }}
              >
                <View style={{ width: s(38) }}>
                  <T size={s(11)} weight="800" align="left">
                    {STAGE_META[stage.key].label}
                  </T>
                </View>
                <View
                  style={{
                    flex: 1,
                    flexDirection: 'row',
                    gap: s(2),
                    height: s(6),
                  }}
                >
                  <Motion
                    kind="fillLeft"
                    active={active}
                    delay={1500 + i * 150}
                    style={{
                      flex: Math.max(share, 0.02),
                      borderRadius: s(3),
                      backgroundColor: primary,
                      opacity: stage.leader === 0 ? 1 : 0.45,
                    }}
                  />
                  <Motion
                    kind="fillRight"
                    active={active}
                    delay={1500 + i * 150}
                    style={{
                      flex: Math.max(1 - share, 0.02),
                      borderRadius: s(3),
                      backgroundColor: OTHER,
                      opacity: stage.leader === 1 ? 1 : 0.45,
                    }}
                  />
                </View>
                <View style={{ width: s(36) }}>
                  <T size={s(11)} color={MUTED} weight="600" align="right">
                    {`${a}:${b}`}
                  </T>
                </View>
              </Motion>
            );
          })}
        </View>
      ) : null}
      {/* 맨 아래에 붙이되, 자리가 모자라면 막대 밑으로 이어진다 */}
      <Motion
        kind="fade"
        active={active}
        delay={2000}
        style={{
          marginTop: 'auto',
          paddingTop: s(8),
          paddingBottom: s(12),
          paddingHorizontal: s(12),
        }}
      >
        <T size={s(9.5)} color={MUTED} weight="500">
          {pair
            ? '나 : 상대 · 공평한 몫보다 많이 맡은 쪽이 이끌어요'
            : '저마다 가장 많이 맡은 일로 정했어요'}
        </T>
      </Motion>
    </View>
  );
}

/* ---------------- 3. 바빴던 달 ---------------- */

function Month({ report, s, active }: P) {
  const m = report.month!;
  const max = Math.max(...m.counts, 1);
  return (
    <View style={{ flex: 1 }}>
      <Head
        s={s}
        active={active}
        over={`${report.headcount > 1 ? '우리가' : '내가'} 가장 바빴던 달`}
        title={monthList(m.months)}
        line={m.line}
        color={WHITE}
        titleColor={GOLD}
        titleSize={m.months.length > 1 ? 32 : 40}
      />
      {m.photos.length ? (
        <>
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'center',
              gap: s(6),
              marginTop: s(12),
            }}
          >
            {m.photos.map((p, i) => (
              <Motion key={i} kind="pop" active={active} delay={800 + i * 100}>
                <Photo
                  photo={p}
                  tint={WHITE}
                  radius={s(12)}
                  style={{
                    width: s(54),
                    height: s(54),
                    borderWidth: 2,
                    borderColor: GOLD,
                  }}
                />
              </Motion>
            ))}
          </View>
          <Motion
            kind="rise"
            active={active}
            delay={1050}
            style={{ marginTop: s(5), paddingHorizontal: s(14) }}
          >
            <T
              size={s(10)}
              color={WHITE}
              weight="500"
              lines={1}
              style={{ opacity: 0.85 }}
            >
              {m.photos.map((p) => p.item.title).join(' · ')}
            </T>
          </Motion>
        </>
      ) : null}
      <View
        style={{
          position: 'absolute',
          left: s(14),
          right: s(14),
          bottom: s(40),
          height: s(112),
          flexDirection: 'row',
          alignItems: 'flex-end',
          gap: s(4),
        }}
      >
        {m.counts.map((c, i) => {
          const top = m.months.includes(i + 1);
          const photo = m.monthPhotos[i];
          return (
            <View
              key={i}
              style={{
                flex: 1,
                alignItems: 'center',
                justifyContent: 'flex-end',
                height: '100%',
              }}
            >
              {photo ? (
                <Motion
                  kind="pop"
                  active={active}
                  delay={900 + i * 60}
                  style={{ marginBottom: s(3) }}
                >
                  <Photo
                    photo={photo}
                    tint={WHITE}
                    radius={s(5)}
                    style={{
                      width: s(17),
                      height: s(17),
                      borderWidth: 1.5,
                      borderColor: top ? GOLD : WHITE,
                    }}
                  />
                </Motion>
              ) : null}
              <Motion
                kind="grow"
                active={active}
                delay={700 + i * 60}
                style={{
                  width: '100%',
                  height: c ? Math.max(s(10), (s(70) * c) / max) : s(6),
                  borderTopLeftRadius: s(5),
                  borderTopRightRadius: s(5),
                  borderBottomLeftRadius: s(2),
                  borderBottomRightRadius: s(2),
                  backgroundColor: top ? GOLD : 'rgba(255,255,255,0.55)',
                }}
              />
            </View>
          );
        })}
      </View>
      {/* 달 이름은 제목 뒤에, 막대와 함께 */}
      <Motion
        kind="fade"
        active={active}
        delay={700}
        style={{
          position: 'absolute',
          left: s(14),
          right: s(14),
          bottom: s(22),
          flexDirection: 'row',
          gap: s(4),
        }}
      >
        {m.counts.map((_, i) => (
          <View
            key={i}
            style={{
              flex: 1,
              alignItems: 'center',
              opacity: i % 3 === 0 ? 1 : 0,
            }}
          >
            {/* 막대보다 넓게 ('10월'이 줄바꿈되지 않게) */}
            <T size={s(9)} color={WHITE} weight="700" style={{ width: s(28) }}>
              {`${i + 1}월`}
            </T>
          </View>
        ))}
      </Motion>
    </View>
  );
}

/* ---------------- 4. 최고의 날 ---------------- */

function Best({ report, s, active }: P) {
  const b = report.best!;
  const onPhoto = Boolean(b.photo);
  const date = dayjs(b.item.done!.date);
  return (
    <View style={{ flex: 1 }}>
      {b.photo ? (
        <>
          <Motion
            kind="zoomOut"
            active={active}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
            }}
          >
            <PhotoImage photo={b.photo.photo} style={FILL} />
          </Motion>
          <Shade from={0.55} to={0.6} top={0.35} />
        </>
      ) : null}
      <Head
        s={s}
        active={active}
        over={b.heading}
        title={b.item.title}
        color={WHITE}
        titleSize={26}
      />
      <Motion
        kind="pop"
        active={active}
        delay={1000}
        style={{
          marginTop: s(onPhoto ? 14 : 22),
          alignSelf: onPhoto ? 'flex-start' : 'center',
          marginLeft: onPhoto ? s(16) : 0,
          width: s(onPhoto ? 90 : 150),
          backgroundColor: WHITE,
          borderRadius: s(12),
          overflow: 'hidden',
          transform: [{ rotate: onPhoto ? '-6deg' : '0deg' }],
        }}
      >
        <View style={{ height: s(12), backgroundColor: '#FF6B6B' }} />
        <View style={{ alignItems: 'center', paddingVertical: s(6) }}>
          <T size={s(9)} color={MUTED} weight="700">
            {date.format('dddd')}
          </T>
          <T size={s(onPhoto ? 19 : 28)} weight="900">
            {date.format('M월 D일')}
          </T>
          <T size={s(10)} color={STAR} weight="700">
            {'★'.repeat(b.rating)}
          </T>
        </View>
      </Motion>
      <View
        style={{
          position: 'absolute',
          left: s(14),
          right: s(14),
          bottom: s(18),
          gap: s(6),
        }}
      >
        {b.quotes.map((q, i) => {
          const mine = q.person.isMe;
          return (
            <Motion
              key={q.person.userId}
              kind="pop"
              active={active}
              delay={1500 + i * 300}
              style={{
                alignSelf: mine ? 'flex-start' : 'flex-end',
                maxWidth: '88%',
                flexDirection: mine ? 'row' : 'row-reverse',
                alignItems: 'center',
                gap: s(5),
                backgroundColor: mine ? WHITE : GOLD,
                borderRadius: s(12),
                borderBottomLeftRadius: mine ? s(3) : s(12),
                borderBottomRightRadius: mine ? s(12) : s(3),
                paddingVertical: s(7),
                paddingHorizontal: s(10),
              }}
            >
              <Avatar person={q.person} size={s(16)} />
              <View style={{ flexShrink: 1 }}>
                <T size={s(11.5)} weight="600" align="left" lines={2}>
                  {q.text}
                </T>
              </View>
            </Motion>
          );
        })}
      </View>
      {b.quotes.length === 0 && !onPhoto ? (
        <View
          style={{ position: 'absolute', left: 0, right: 0, bottom: s(28) }}
        >
          <CategoryIcon category={b.item.category} size={s(40)} color={WHITE} />
        </View>
      ) : null}
    </View>
  );
}

/* ---------------- 5. 단골 동네 ---------------- */

/** 거품 자리 (폭 250 기준): x, y, 지름. 위 머리말 아래 영역 안에서 */
const BUBBLES = [
  [10, 8, 112],
  [135, 0, 84],
  [150, 94, 76],
  [20, 132, 62],
  [90, 128, 58],
  [40, 200, 56],
  [110, 196, 50],
  [170, 182, 58],
] as const;
const PASTELS = [
  '#D6ECFF',
  '#E2F6E9',
  '#FFE0EC',
  '#FFF1D6',
  '#EDE7FF',
  '#F2F4F6',
  '#FFE8DA',
];

function Area({ report, s, height, active, primary }: P) {
  const a = report.area!;
  // 거품 자리(폭 250 기준 높이 260)가 카드에 다 들어가게 줄인다
  const k = Math.min(1, (height - s(176)) / s(260));
  const z = (n: number) => s(n) * k;
  return (
    <View style={{ flex: 1 }}>
      <Head
        s={s}
        active={active}
        over={`${report.headcount > 1 ? '우리가' : '내가'} 자주 간 동네는`}
        title={`“${a.name}”`}
        line={a.line}
      />
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: s(146),
          bottom: s(28),
        }}
      >
        {a.bubbles.map((b, i) => {
          const [x, y, d] = BUBBLES[i];
          const top = i === 0;
          return (
            <Motion
              key={b.name}
              kind="pop"
              active={active}
              delay={800 + i * 100}
              style={{
                position: 'absolute',
                left: z(x) + (s(230) * (1 - k)) / 2,
                top: z(y),
                width: z(d),
                height: z(d),
                borderRadius: z(d / 2),
                overflow: 'hidden',
                borderWidth: top ? 3 : 2,
                borderColor: top ? primary : WHITE,
                backgroundColor: top
                  ? primary
                  : PASTELS[(i - 1) % PASTELS.length],
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {b.photo ? (
                <View
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                  }}
                >
                  <PhotoImage photo={b.photo.photo} style={FILL} />
                  <View
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      right: 0,
                      bottom: 0,
                      backgroundColor: 'rgba(0,0,0,0.25)',
                    }}
                  />
                </View>
              ) : null}
              <T
                size={z(top ? 18 : 11)}
                color={b.photo || top ? WHITE : '#4E5968'}
                weight="800"
                lines={1}
              >
                {b.name}
              </T>
              <T
                size={z(9)}
                color={b.photo || top ? WHITE : '#4E5968'}
                weight="600"
              >
                {`${b.count}번`}
              </T>
            </Motion>
          );
        })}
      </View>
      <Motion
        kind="fade"
        active={active}
        delay={2000}
        style={{ position: 'absolute', left: 0, right: 0, bottom: s(12) }}
      >
        <T size={s(10)} color={MUTED} weight="500">
          해낸 곳의 동네를 세었어요
        </T>
      </Motion>
    </View>
  );
}

/* ---------------- 6. 별점 궁합 ---------------- */

function Match({ report, s, active, primary }: P) {
  const m = report.match!;
  const count = useCountUp(m.percent, active, 500);
  const [a, b] = m.pair;
  const over =
    report.headcount > 2
      ? `취향이 가장 잘 맞는 둘 · ${a.isMe ? '나' : a.name} · ${b.name}`
      : '우리 별점 궁합';
  return (
    <View style={{ flex: 1 }}>
      <Head
        s={s}
        active={active}
        over={over}
        title={`${count}%`}
        line={m.line}
        titleColor={MATCH_INK}
        titleSize={42}
      />
      {m.apart ? (
        <Motion
          kind="pop"
          active={active}
          delay={900}
          style={{
            marginHorizontal: s(16),
            marginTop: s(14),
            backgroundColor: WHITE,
            borderRadius: s(16),
            padding: s(6),
          }}
        >
          <View
            style={{ height: s(118), borderRadius: s(12), overflow: 'hidden' }}
          >
            <Photo
              photo={m.apart.photo}
              item={m.apart.item}
              tint={MATCH_INK}
              style={{ flex: 1 }}
            />
            <View style={{ position: 'absolute', left: s(8), bottom: s(6) }}>
              <T
                size={s(9.5)}
                color={m.apart.photo ? WHITE : MUTED}
                weight="700"
                align="left"
              >
                가장 다르게 본 곳
              </T>
              <T
                size={s(12)}
                color={m.apart.photo ? WHITE : INK}
                weight="800"
                align="left"
                lines={1}
              >
                {m.apart.item.title}
              </T>
            </View>
          </View>
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              paddingHorizontal: s(6),
              paddingTop: s(8),
              paddingBottom: s(4),
            }}
          >
            <View
              style={{ flexDirection: 'row', alignItems: 'center', gap: s(4) }}
            >
              <Avatar person={a} size={s(18)} />
              <T size={s(12)} color={STAR} weight="700">
                {'★'.repeat(m.apart.ratings[0])}
              </T>
            </View>
            <View
              style={{ flexDirection: 'row', alignItems: 'center', gap: s(4) }}
            >
              <T size={s(12)} color="#FF8A34" weight="700">
                {'★'.repeat(m.apart.ratings[1])}
              </T>
              <Avatar person={b} size={s(18)} />
            </View>
          </View>
        </Motion>
      ) : null}
      <Motion
        kind="rise"
        active={active}
        delay={1400}
        style={{
          flexDirection: 'row',
          gap: s(6),
          marginHorizontal: s(16),
          marginTop: s(10),
        }}
      >
        {(
          [
            ['똑같이 준 곳', m.same],
            ['하나 차이', m.near],
            ['크게 갈림', m.far],
          ] as const
        ).map(([label, value]) => (
          <View
            key={label}
            style={{
              flex: 1,
              backgroundColor: WHITE,
              borderRadius: s(12),
              paddingVertical: s(8),
              alignItems: 'center',
            }}
          >
            <T size={s(9.5)} color={MUTED} weight="600">
              {label}
            </T>
            <T
              size={s(16)}
              weight="800"
              color={label === '똑같이 준 곳' ? primary : INK}
            >
              {`${value}곳`}
            </T>
          </View>
        ))}
      </Motion>
    </View>
  );
}

/* ---------------- 7. 공유 카드 ---------------- */

function Share({ report, people, spaceName, s, height, active }: P) {
  const sh = report.share;
  // 네 칸이 카드 안에 다 들어가게 (머리말·아래 글씨 자리를 빼고)
  const tileHeight = Math.min(s(108), (height - s(150)) / 2);
  const over = report.partner
    ? `${nim(report.partner.name)}과 나의 ${report.year}`
    : people.length > 2
      ? `${spaceName ?? '우리 공간'}의 ${report.year}`
      : `나의 ${report.year}`;
  const facts = [
    `${report.total}개`,
    `${report.days}번의 날`,
    report.match ? `별점 궁합 ${report.match.percent}%` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <View style={{ flex: 1 }}>
      <Svg
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        width="100%"
        height="100%"
      >
        <Defs>
          <LinearGradient id="share" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#FF9AB8" />
            <Stop offset="1" stopColor="#FF8A34" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#share)" />
      </Svg>
      <View style={{ paddingTop: s(20), paddingHorizontal: s(16) }}>
        <Motion
          kind="rise"
          active={active}
          delay={100}
          style={{
            flexDirection: 'row',
            justifyContent: 'center',
            alignItems: 'center',
            gap: s(5),
          }}
        >
          {report.partner ? (
            <Avatar person={report.partner} size={s(20)} />
          ) : null}
          <T size={s(12)} color={WHITE} weight="700" lines={1}>
            {over}
          </T>
        </Motion>
        <Motion
          kind="drop"
          active={active}
          delay={350}
          style={{ marginTop: s(4) }}
        >
          <T size={s(28)} color={WHITE} weight="900" lines={1}>
            {sh.title}
          </T>
        </Motion>
        <Motion kind="rise" active={active} delay={500}>
          <T size={s(11)} color={WHITE} weight="500" style={{ opacity: 0.9 }}>
            {facts}
          </T>
        </Motion>
      </View>
      {/* 네컷 틀은 제목 뒤에 */}
      <Motion
        kind="rise"
        active={active}
        delay={650}
        style={{
          marginHorizontal: s(16),
          marginTop: s(14),
          backgroundColor: WHITE,
          padding: s(6),
          paddingBottom: 0,
        }}
      >
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: s(5) }}>
          {sh.tiles.map((t, i) => (
            <Motion
              key={t.item.id}
              kind="fade"
              active={active}
              delay={800 + i * 300}
              style={{
                width: (s(250 - 32 - 12) - s(5)) / 2,
                height: tileHeight,
                backgroundColor: SOFT,
                overflow: 'hidden',
              }}
            >
              {t.photo ? (
                <>
                  <PhotoImage photo={t.photo.photo} style={FILL} />
                  <Shade from={0} to={0.55} top={0.5} />
                </>
              ) : (
                <View
                  style={{
                    position: 'absolute',
                    top: s(14),
                    left: 0,
                    right: 0,
                    alignItems: 'center',
                  }}
                >
                  <CategoryIcon
                    category={t.item.category}
                    size={s(26)}
                    color={MUTED}
                  />
                </View>
              )}
              <View
                style={{
                  position: 'absolute',
                  left: s(6),
                  right: s(6),
                  bottom: s(5),
                }}
              >
                <T
                  size={s(9.5)}
                  color={t.photo ? WHITE : MUTED}
                  weight="700"
                  align="left"
                >
                  {dayjs(t.item.done!.date).format('M월 D일')}
                </T>
                <T
                  size={s(10)}
                  color={t.photo ? WHITE : INK}
                  weight="800"
                  align="left"
                  lines={1}
                >
                  {t.item.title}
                </T>
              </View>
            </Motion>
          ))}
        </View>
        <Motion
          kind="fade"
          active={active}
          delay={800 + sh.tiles.length * 300}
          style={{ paddingVertical: s(7) }}
        >
          <T size={s(10)} weight="800">
            {`✓ ${report.year} ${report.headcount > 1 ? '우리' : '나의'} 기록 · DoIt2`}
          </T>
        </Motion>
      </Motion>
    </View>
  );
}
