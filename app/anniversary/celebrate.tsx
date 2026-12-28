import { router, useLocalSearchParams } from 'expo-router';
import { ChevronRight, Mail } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

import { Icon, Text } from '@/components/atoms';
import { SHARE_COLOR } from '@/components/anniversary/ShareCards';
import { PhotoImage } from '@/components/bucket/DonePhoto';
import { Motion, useCountUp } from '@/components/bucket/report/Motion';
import { ANNIVERSARY_STYLE } from '@/constants/anniversaryStyle';
import { CategoryIcon } from '@/components/bucket/CategoryIcon';
import { categoryTint } from '@/constants/categoryTint';
import { enterSpaceOf, openPlaced } from '@/hooks/useAllSpaces';
import { useLetters } from '@/hooks/useLetters';
import { celebrationText } from '@/lib/anniversary/celebrate';
import { isPlannedFor } from '@/lib/anniversary/link';
import { isOpen } from '@/lib/anniversary/letter';
import { sharePhotos } from '@/lib/anniversary/shareCard';
import { getCategory, KIND_META, type BucketItem } from '@/lib/bucket/types';
import { todayKey } from '@/lib/date';
import type { Anniversary } from '@/lib/anniversary/types';
import { trackStep } from '@/lib/steps';
import {
  anniversaryKey,
  useAnniversaryStore,
} from '@/store/useAnniversaryStore';
import { LOCAL_KEY, useBucketStore } from '@/store/useBucketStore';
import { useLetterStore } from '@/store/useLetterStore';
import { useSpace, useSpaceStore } from '@/store/useSpaceStore';

/** 폴라로이드 자리 (위쪽에 흩어 둔다). x는 화면 너비에 대한 비율 */
const PHOTOS = [
  { x: 0.06, top: 36, size: 112, rotate: -8, delay: 150 },
  { x: 0.36, top: 14, size: 124, rotate: 5, delay: 350 },
  { x: 0.66, top: 52, size: 104, rotate: 9, delay: 550 },
] as const;

/** 꽃가루: 손으로 흩어 둬서 몰리지 않게. x: 0~1 */
const CONFETTI = [
  { x: 0.04, w: 8, h: 14, delay: 0, drift: 14, color: '#FFD84D' },
  { x: 0.12, w: 6, h: 6, delay: 260, drift: -10, color: '#FFFFFF' },
  { x: 0.2, w: 9, h: 12, delay: 120, drift: 18, color: '#FFB3C7' },
  { x: 0.29, w: 6, h: 10, delay: 420, drift: -16, color: '#FFD84D' },
  { x: 0.37, w: 7, h: 7, delay: 60, drift: 12, color: '#FFFFFF' },
  { x: 0.46, w: 8, h: 14, delay: 320, drift: -12, color: '#9EE6D5' },
  { x: 0.54, w: 6, h: 10, delay: 180, drift: 16, color: '#FFD84D' },
  { x: 0.62, w: 9, h: 9, delay: 480, drift: -18, color: '#FFFFFF' },
  { x: 0.7, w: 7, h: 13, delay: 40, drift: 10, color: '#B9D4FF' },
  { x: 0.78, w: 6, h: 6, delay: 300, drift: -14, color: '#FFD84D' },
  { x: 0.86, w: 8, h: 12, delay: 140, drift: 20, color: '#FFB3C7' },
  { x: 0.94, w: 6, h: 10, delay: 380, drift: -10, color: '#FFFFFF' },
];
const FALL_MS = 2600;

/** 오늘 하기로 한 것을 이만큼만 펼친다 (나머지는 '외 N개') */
const MAX_PLANNED = 2;
const PHOTO_HEIGHT = 210;
/** 이보다 낮게 줄여야 하면 사진을 아예 뺀다 */
const MIN_PHOTO_HEIGHT = 90;
const NO_ITEMS: BucketItem[] = [];
const NO_ANNIVERSARIES: Anniversary[] = [];

/** 그날 처음 앱을 열었을 때 한 번 뜨는 축하 화면 (AnniversaryCelebration이 연다) */
export default function CelebrateScreen() {
  const params = useLocalSearchParams<{ id?: string; space?: string }>();
  const spaceId =
    !params.space || params.space === LOCAL_KEY ? null : params.space;
  const anniversary = useAnniversaryStore((s) =>
    s.bySpace[anniversaryKey(spaceId)]?.find((a) => a.id === params.id)
  );
  // 그 공간의 목록 (지금 보고 있는 곳이 아니면 받아 둔 것)
  const items = useBucketStore((s) =>
    s.spaceId === spaceId ? s.items : s.cache[spaceId ?? LOCAL_KEY]
  );
  // 혼자 쓰는 공간·'나만 보기'에서는 '같이'를 빼고 말한다
  const space = useSpace(spaceId);
  const together = !!space && !space.is_personal;
  const today = todayKey();
  const [openedAt] = useState(() => Date.now());
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  // 오늘 이 기념일에 하기로 한 것
  const siblings = useAnniversaryStore(
    (s) => s.bySpace[anniversaryKey(spaceId)] ?? NO_ANNIVERSARIES
  );
  const planned = useMemo(() => {
    const alive = new Set(siblings.map((a) => a.id));
    return (items ?? NO_ITEMS).filter((it) =>
      isPlannedFor(it, params.id ?? '', today, alive)
    );
  }, [items, siblings, params.id, today]);

  const text = useMemo(
    () =>
      anniversary
        ? celebrationText(anniversary, items ?? [], today, together)
        : null,
    [anniversary, items, today, together]
  );
  const photos = useMemo(
    () =>
      anniversary
        ? sharePhotos(anniversary, items ?? [], today, PHOTOS.length)
        : [],
    [anniversary, items, today]
  );

  useEffect(() => {
    if (anniversary) trackStep('anniversary_celebrate', 'shown');
  }, [anniversary]);

  // 오늘 도착한 편지 (아직 안 열어 본 것)
  const { letters } = useLetters(together ? anniversary?.id : undefined);
  const me = useSpaceStore((s) => s.userId);
  const seen = useLetterStore((s) => s.opened);
  const arrived = letters?.find(
    (l) =>
      l.author !== me &&
      l.day === today &&
      isOpen(l, openedAt) &&
      !seen.includes(l.id)
  );

  // 지워졌으면 조용히 닫는다
  useEffect(() => {
    if (!anniversary && router.canGoBack()) router.back();
  }, [anniversary]);
  if (!anniversary || !text) return null;

  const color = SHARE_COLOR[anniversary.kind];
  const { icon } = ANNIVERSARY_STYLE[anniversary.kind];
  const rows = planned.slice(0, MAX_PLANNED);
  const more = planned.length - rows.length;
  // 하기로 한 것까지 보이면 자리가 모자라서, 작은 폰에서는 사진부터 줄인다
  const needed =
    insets.top +
    insets.bottom +
    (arrived ? 204 : 136) +
    (planned.length > 0 ? 200 + rows.length * 56 + (more > 0 ? 36 : 0) : 200);
  const photoHeight = Math.min(PHOTO_HEIGHT, height - needed);
  const showPhotos = photoHeight >= MIN_PHOTO_HEIGHT;
  const scale = photoHeight / PHOTO_HEIGHT;
  const quiet = !!arrived || planned.length > 0;
  const go = (pathname: '/anniversary/plan' | '/anniversary/share') => {
    // 고르는 화면·자랑 카드는 그 공간의 목록을 쓴다
    enterSpaceOf(spaceId);
    router.replace({
      pathname,
      params: {
        id: anniversary.id,
        space: spaceId ?? LOCAL_KEY,
        ...(pathname === '/anniversary/plan' ? { day: today } : {}),
      },
    });
  };

  return (
    <View className="flex-1" style={{ backgroundColor: color.strong }}>
      <Confetti />
      <SafeAreaView edges={['top']} className="flex-1">
        {/* 사진과 글은 버튼 위 남은 자리의 가운데에 */}
        <View className="flex-1 justify-center pb-6">
          <View style={{ height: showPhotos ? photoHeight : 0 }}>
            {!showPhotos ? null : photos.length ? (
              photos.map((p, i) => {
                const at = PHOTOS[i];
                return (
                  <Motion
                    key={p.path ?? p.uri ?? i}
                    kind="fall"
                    active
                    delay={at.delay}
                    rotate={at.rotate}
                    style={{
                      position: 'absolute',
                      left: at.x * width,
                      top: at.top * scale,
                      width: at.size * scale,
                      height: at.size * scale + 14,
                      backgroundColor: '#FFFFFF',
                      padding: 5,
                      paddingBottom: 19,
                      shadowColor: '#000',
                      shadowOpacity: 0.25,
                      shadowRadius: 8,
                      elevation: 5,
                    }}
                  >
                    <View className="flex-1 overflow-hidden bg-muted">
                      <PhotoImage
                        photo={p}
                        style={{
                          width: '100%',
                          height: '100%',
                          aspectRatio: undefined,
                        }}
                      />
                    </View>
                  </Motion>
                );
              })
            ) : (
              // 사진이 없으면 종류 아이콘을 크게
              <View className="flex-1 items-center justify-center">
                <Motion
                  kind="pop"
                  active
                  delay={200}
                  style={{
                    width: 120 * scale,
                    height: 120 * scale,
                    borderRadius: 60,
                    backgroundColor: 'rgba(255,255,255,0.18)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon
                    as={icon}
                    size={56 * scale}
                    color="#FFFFFF"
                    strokeWidth={2}
                  />
                </Motion>
              </View>
            )}
          </View>

          <View className="gap-1 px-6 pt-6">
            <Motion kind="rise" active delay={700}>
              <T size={15} weight="600" style={{ opacity: 0.9 }}>
                오늘은
              </T>
            </Motion>
            <Motion kind="drop" active delay={850}>
              <View className="flex-row items-center gap-3">
                <View className="shrink">
                  <T size={46} weight="800" numberOfLines={1} lineHeight={56}>
                    {text.label}
                  </T>
                </View>
                <Motion
                  kind="pop"
                  active
                  delay={1250}
                  style={{
                    width: 48,
                    height: 32,
                    borderRadius: 16,
                    backgroundColor: '#FFD84D',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon as={icon} size={18} color="#191F28" strokeWidth={2.5} />
                </Motion>
              </View>
            </Motion>
            <Motion kind="rise" active delay={1100}>
              <T size={17} weight="600">
                {text.line}
              </T>
            </Motion>
            {planned.length === 0 ? (
              <Motion kind="rise" active delay={1400}>
                <Note note={text.note} />
              </Motion>
            ) : null}
          </View>
          {planned.length > 0 ? (
            <Motion
              kind="rise"
              active
              delay={1400}
              style={{ paddingHorizontal: 24, paddingTop: 20 }}
            >
              <PlannedCard
                rows={rows}
                total={planned.length}
                ink={color.ink}
                onOpen={(item) => {
                  trackStep('anniversary_celebrate', 'item');
                  openPlaced({ spaceId, item });
                }}
                onMore={() =>
                  router.push({
                    pathname: '/anniversary/edit',
                    params: {
                      id: anniversary.id,
                      space: spaceId ?? LOCAL_KEY,
                    },
                  })
                }
              />
            </Motion>
          ) : null}
        </View>

        <View
          className="gap-3 px-6"
          style={{ paddingBottom: insets.bottom + 20 }}
        >
          {arrived ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                trackStep('anniversary_celebrate', 'letter');
                router.replace({
                  pathname: '/anniversary/letter',
                  params: { id: arrived.id },
                });
              }}
              className="h-14 flex-row items-center justify-center gap-2 rounded-full active:opacity-80"
              style={{ backgroundColor: '#FFFFFF' }}
            >
              <Icon as={Mail} size={18} color={color.ink} />
              <Text weight="700" size={16} style={{ color: color.ink }}>
                도착한 편지 열기
              </Text>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              trackStep('anniversary_celebrate', 'plan');
              go('/anniversary/plan');
            }}
            className="h-14 items-center justify-center rounded-full active:opacity-80"
            // 편지가 왔거나 하기로 한 것이 있으면 그쪽이 먼저 보이게 한 단계 물러난다
            style={{
              backgroundColor: quiet ? 'rgba(0,0,0,0.18)' : '#FFFFFF',
            }}
          >
            <Text
              weight="700"
              size={16}
              style={{ color: quiet ? '#FFFFFF' : color.ink }}
            >
              {planned.length > 0 ? '더 고르기' : '이날 뭐 할까요?'}
            </Text>
          </Pressable>
          <View className="flex-row">
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                trackStep('anniversary_celebrate', 'share');
                go('/anniversary/share');
              }}
              className="h-12 flex-1 items-center justify-center active:opacity-60"
            >
              <T size={15} weight="600">
                자랑 카드 만들기
              </T>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                trackStep('anniversary_celebrate', 'close');
                if (router.canGoBack()) router.back();
                else router.replace('/');
              }}
              className="h-12 flex-1 items-center justify-center active:opacity-60"
            >
              <T size={15} weight="600" style={{ opacity: 0.85 }}>
                닫기
              </T>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

/** 오늘 하기로 한 것. 흰 카드라 어두운 화면에서도 밝은 색을 쓴다 */
function PlannedCard({
  rows,
  total,
  ink,
  onOpen,
  onMore,
}: {
  rows: BucketItem[];
  total: number;
  ink: string;
  onOpen: (item: BucketItem) => void;
  onMore: () => void;
}) {
  return (
    <View
      className="rounded-3xl px-4 pb-2 pt-3.5"
      style={{ backgroundColor: '#FFFFFF' }}
    >
      <Text
        weight="700"
        size={14}
        allowFontScaling={false}
        style={{ color: ink }}
      >
        오늘 하기로 한 것 {total}
      </Text>
      {rows.map((item) => (
        <Pressable
          key={item.id}
          accessibilityRole="button"
          onPress={() => onOpen(item)}
          className="h-14 flex-row items-center gap-3 active:opacity-60"
        >
          <View
            className="h-9 w-9 items-center justify-center rounded-full"
            style={{
              backgroundColor: categoryTint(item.category, 'light').bg,
            }}
          >
            <CategoryIcon
              category={item.category}
              size={18}
              color={categoryTint(item.category, 'light').fg}
            />
          </View>
          <View className="flex-1">
            <Text
              weight="600"
              size={15}
              numberOfLines={1}
              allowFontScaling={false}
              style={{ color: '#191F28' }}
            >
              {item.title}
            </Text>
            <Text
              size={12}
              numberOfLines={1}
              allowFontScaling={false}
              style={{ color: '#6B7684' }}
            >
              {KIND_META[item.kind].label} · {getCategory(item.category).label}
            </Text>
          </View>
          <Icon as={ChevronRight} size={16} color="#8B95A1" />
        </Pressable>
      ))}
      {total > rows.length ? (
        <Pressable
          accessibilityRole="button"
          onPress={onMore}
          className="h-9 items-center justify-center active:opacity-60"
        >
          <Text
            weight="600"
            size={13}
            allowFontScaling={false}
            style={{ color: ink }}
          >
            외 {total - rows.length}개 더 보기
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** 흰 글씨. 큰 글씨 설정에 밀려 겹치지 않게 글씨 크기는 고정 */
function T({
  size,
  weight,
  lineHeight,
  numberOfLines,
  style,
  children,
}: {
  size: number;
  weight: '500' | '600' | '700' | '800';
  lineHeight?: number;
  numberOfLines?: number;
  style?: object;
  children: React.ReactNode;
}) {
  return (
    <Text
      size={size}
      weight={weight}
      numberOfLines={numberOfLines}
      allowFontScaling={false}
      style={[{ color: '#FFFFFF' }, lineHeight ? { lineHeight } : null, style]}
    >
      {children}
    </Text>
  );
}

/** '그동안 같이 버킷리스트 12개를 해냈어요' (수는 세어 올라간다) */
function Note({
  note,
}: {
  note: { before: string; bold?: string; after?: string };
}) {
  const target = note.bold ? parseInt(note.bold, 10) : 0;
  const n = useCountUp(target, !!note.bold, 1500);
  return (
    <T size={15} weight="500" lineHeight={24} style={{ opacity: 0.95 }}>
      {note.before}
      {note.bold ? (
        <Text
          size={15}
          weight="800"
          allowFontScaling={false}
          style={{ color: '#FFFFFF' }}
        >
          {`${n}개`}
        </Text>
      ) : null}
      {note.after ?? ''}
    </T>
  );
}

/** 위에서 꽃가루가 한 번 떨어진다. '동작 줄이기'를 켰으면 보이지 않는다 */
function Confetti() {
  const reduced = useReducedMotion();
  const { width, height } = useWindowDimensions();
  if (reduced) return null;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="absolute inset-0 overflow-hidden"
    >
      {CONFETTI.map((c) => (
        <Piece key={c.x} {...c} left={c.x * width} distance={height * 0.85} />
      ))}
    </View>
  );
}

function Piece({
  w,
  h,
  delay,
  drift,
  color,
  left,
  distance,
}: (typeof CONFETTI)[number] & { left: number; distance: number }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(
      delay,
      withTiming(1, { duration: FALL_MS, easing: Easing.out(Easing.quad) })
    );
  }, [delay, p]);
  const style = useAnimatedStyle(() => ({
    opacity: p.value < 0.7 ? 1 : (1 - p.value) / 0.3,
    transform: [
      { translateY: -h + p.value * (distance + h) },
      { translateX: Math.sin(p.value * Math.PI * 3) * drift },
      { rotate: `${p.value * drift * 30}deg` },
    ],
  }));
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          top: 0,
          left,
          width: w,
          height: h,
          borderRadius: 2,
          backgroundColor: color,
        },
        style,
      ]}
    />
  );
}
