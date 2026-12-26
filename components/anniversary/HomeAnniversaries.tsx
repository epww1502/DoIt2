import dayjs from 'dayjs';
import { router } from 'expo-router';
import { ChevronRight, Pin, Share2 } from 'lucide-react-native';
import { useMemo } from 'react';
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/atoms';
import { SHARE_COLOR } from '@/components/anniversary/ShareCards';
import { PhotoImage } from '@/components/bucket/DonePhoto';
import { Motion } from '@/components/bucket/report/Motion';
import { SpaceTag } from '@/components/space/SpaceTag';
import { ANNIVERSARY_STYLE } from '@/constants/anniversaryStyle';
import { useThemeMode } from '@/contexts/ThemeModeContext';
import { enterSpaceOf, useAllSpacesOn } from '@/hooks/useAllSpaces';
import type { PlacedAnniversary } from '@/hooks/useAnniversaries';
import {
  dayCount,
  headline,
  headlineChip,
  todayLabel,
  upcomingDates,
} from '@/lib/anniversary/dates';
import { pastRecords } from '@/lib/anniversary/past';
import { sharePhotos } from '@/lib/anniversary/shareCard';
import { LOCAL_KEY, useBucketStore } from '@/store/useBucketStore';

/** 전체 보기에서 공간마다 하나씩 올려 둔 것이 목록을 밀어내지 않게 */
const MAX_LINES = 2;

/**
 * 홈에 보일 것. 오늘인 것 하나는 크게, 맨 위에 두기로 한 것은 한 줄로.
 * 정기 모임은 자주 돌아와서 맨 위에 두기로 한 것만 크게 보여준다
 */
export function pickHomeAnniversaries(
  placed: PlacedAnniversary[],
  today: string
) {
  const big =
    placed
      .filter(
        ({ item }) =>
          (item.pinned || item.kind !== 'meet') && todayLabel(item, today)
      )
      .sort((a, b) => Number(b.item.pinned) - Number(a.item.pinned))[0] ?? null;
  const lines = placed
    .filter(
      (p) =>
        p !== big &&
        p.item.pinned &&
        // 다녀온 여행은 내려온다
        (p.item.kind !== 'trip' || upcomingDates(p.item, today, 1).length > 0)
    )
    .slice(0, MAX_LINES);
  return { big, lines };
}

/** 버킷리스트 맨 위의 기념일. 보일 것이 없으면 아무것도 그리지 않는다 */
export function HomeAnniversaries({
  placed,
  today,
}: {
  placed: PlacedAnniversary[];
  today: string;
}) {
  const { big, lines } = pickHomeAnniversaries(placed, today);
  if (!big && lines.length === 0) return null;
  return (
    <View className="gap-3">
      {big ? <TodayCard placed={big} today={today} /> : null}
      {lines.map((p) => (
        <AnniversaryLine
          key={p.item.id}
          placed={p}
          today={today}
          onPress={() => router.push('/anniversary')}
        />
      ))}
    </View>
  );
}

/** '함께한 지 987일 · 1000일 D-13' 한 줄 */
export function AnniversaryLine({
  placed: { spaceId, item },
  today,
  pin = false,
  onPress,
}: {
  placed: PlacedAnniversary;
  today: string;
  /** 모아보기: 화살표 대신 핀 */
  pin?: boolean;
  onPress: () => void;
}) {
  const all = useAllSpacesOn();
  const { colorScheme } = useThemeMode();
  const { icon, ramp } = ANNIVERSARY_STYLE[item.kind];
  const tint = ramp[colorScheme];
  const title = headline(item, today);
  const chip = headlineChip(item, today);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${chip}`}
      onPress={onPress}
      className="h-14 flex-row items-center gap-2 rounded-2xl px-4 active:opacity-80"
      style={{ backgroundColor: tint.bg }}
    >
      <Icon as={icon} size={18} color={tint.fg} />
      <Text
        weight="700"
        size={15}
        numberOfLines={1}
        className="flex-1"
        style={{ color: tint.fg }}
      >
        {title}
      </Text>
      {/* 이름표는 스스로 위쪽에 붙어서 한 겹 감싸 가운데 둔다 */}
      {all ? (
        <View>
          <SpaceTag spaceId={spaceId} />
        </View>
      ) : null}
      <View className="rounded-full bg-background px-2.5 py-1">
        <Text weight="600" size={12} style={{ color: tint.fg }}>
          {chip}
        </Text>
      </View>
      <Icon as={pin ? Pin : ChevronRight} size={16} color={tint.fg} />
    </Pressable>
  );
}

/** 사진 두 장 자리 (오른쪽 위, 기울기) */
const TODAY_PHOTOS = [
  { right: 70, top: 14, size: 60, rotate: -7 },
  { right: 14, top: 24, size: 58, rotate: 6 },
] as const;

/** 그날 하루만 보이는 큰 카드. 자랑 카드와 같은 모양 (진한 색, 폴라로이드, 굵은 글씨) */
function TodayCard({
  placed: { spaceId, item },
  today,
}: {
  placed: PlacedAnniversary;
  today: string;
}) {
  const all = useAllSpacesOn();
  const color = SHARE_COLOR[item.kind];
  const { icon } = ANNIVERSARY_STYLE[item.kind];
  const items = useBucketStore((s) => s.items);
  const currentSpace = useBucketStore((s) => s.spaceId);
  const own = spaceId === currentSpace;
  // 지난 그날에 한 것 하나와 사진 두 장 (이 공간 것일 때만)
  const lastTime = useMemo(
    () => (own ? (pastRecords(item, items, today)[0] ?? null) : null),
    [own, item, items, today]
  );
  const photos = useMemo(
    () => (own ? sharePhotos(item, items, today, TODAY_PHOTOS.length) : []),
    [own, item, items, today]
  );
  const days = dayCount(item.date, today);
  const line =
    item.kind === 'couple'
      ? `함께한 지 ${days}일`
      : item.kind === 'wedding' && item.date < today
        ? `결혼한 지 ${days}일`
        : item.kind === 'birthday'
          ? '잊지 말고 축하해요'
          : dayjs(today).format('M월 D일 dddd');
  const label = todayLabel(item, today) ?? item.title;
  return (
    <View
      className="overflow-hidden rounded-3xl"
      style={{ backgroundColor: color.strong, minHeight: 196 }}
    >
      {photos.map((p, i) => {
        const at = TODAY_PHOTOS[i];
        return (
          <Motion
            key={p.path ?? p.uri ?? i}
            kind="fall"
            active
            delay={100 + i * 150}
            rotate={at.rotate}
            style={{
              position: 'absolute',
              right: at.right,
              top: at.top,
              width: at.size,
              height: at.size + 8,
              backgroundColor: '#FFFFFF',
              padding: 3,
              paddingBottom: 11,
              shadowColor: '#000',
              shadowOpacity: 0.25,
              shadowRadius: 6,
              elevation: 4,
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
      })}
      <View
        className="gap-0.5 px-4 pt-4"
        style={{ paddingRight: photos.length ? 140 : 16 }}
      >
        <Text size={13} weight="600" style={{ color: '#FFFFFF', opacity: 0.9 }}>
          오늘은
        </Text>
        <View className="flex-row items-center gap-2">
          <View className="shrink">
            <Text
              size={30}
              weight="800"
              numberOfLines={1}
              style={{ color: '#FFFFFF', lineHeight: 38 }}
            >
              {label}
            </Text>
          </View>
          <Motion
            kind="pop"
            active
            delay={500}
            style={{
              width: 34,
              height: 24,
              borderRadius: 12,
              backgroundColor: '#FFD84D',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon as={icon} size={14} color="#191F28" strokeWidth={2.5} />
          </Motion>
        </View>
        <Text size={13} weight="500" style={{ color: '#FFFFFF', opacity: 0.9 }}>
          {line}
        </Text>
        {all ? (
          <View className="mt-1 self-start">
            <SpaceTag spaceId={spaceId} />
          </View>
        ) : null}
      </View>
      {lastTime ? (
        <View
          className="mx-4 mt-3 rounded-xl px-3 py-2"
          style={{ backgroundColor: 'rgba(255,255,255,0.18)' }}
        >
          <Text
            size={12}
            weight="500"
            numberOfLines={1}
            style={{ color: '#FFFFFF' }}
          >
            {`지난 ${lastTime.label}엔 '${lastTime.item.title}'`}
          </Text>
        </View>
      ) : null}
      <View className="mt-auto flex-row gap-2 px-4 pb-4 pt-3">
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            // 고르는 화면은 지금 공간의 목록을 보여준다
            enterSpaceOf(spaceId);
            router.push({
              pathname: '/anniversary/plan',
              params: { day: today, id: item.id, space: spaceId ?? LOCAL_KEY },
            });
          }}
          className="h-11 flex-1 items-center justify-center rounded-full active:opacity-80"
          style={{ backgroundColor: '#FFFFFF' }}
        >
          <Text weight="700" size={15} style={{ color: color.ink }}>
            이날 뭐 할까요?
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="자랑 카드 만들기"
          onPress={() =>
            router.push({
              pathname: '/anniversary/share',
              params: { id: item.id, space: spaceId ?? LOCAL_KEY },
            })
          }
          className="h-11 flex-row items-center justify-center gap-1 rounded-full px-4 active:opacity-70"
          style={{ backgroundColor: 'rgba(255,255,255,0.22)' }}
        >
          <Icon as={Share2} size={15} color="#FFFFFF" />
          <Text weight="700" size={14} style={{ color: '#FFFFFF' }}>
            자랑
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
