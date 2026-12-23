import dayjs from 'dayjs';
import { router } from 'expo-router';
import { ChevronRight, PartyPopper, Pin } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/atoms';
import { SpaceTag } from '@/components/space/SpaceTag';
import { ANNIVERSARY_STYLE } from '@/constants/anniversaryStyle';
import { useThemeMode } from '@/contexts/ThemeModeContext';
import { enterSpaceOf, useAllSpacesOn } from '@/hooks/useAllSpaces';
import type { PlacedAnniversary } from '@/hooks/useAnniversaries';
import {
  headline,
  headlineChip,
  todayLabel,
  upcomingDates,
  withIeyo,
} from '@/lib/anniversary/dates';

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

/** 그날 하루만 보이는 큰 카드 */
function TodayCard({
  placed: { spaceId, item },
  today,
}: {
  placed: PlacedAnniversary;
  today: string;
}) {
  const all = useAllSpacesOn();
  const { colorScheme } = useThemeMode();
  const tint = ANNIVERSARY_STYLE[item.kind].ramp[colorScheme];
  const start = dayjs(item.date).format('YYYY년 M월 D일');
  const line =
    item.kind === 'couple'
      ? `${start}부터 함께했어요`
      : item.kind === 'wedding' && item.date < today
        ? `${start}에 결혼했어요`
        : item.kind === 'birthday'
          ? '잊지 말고 축하해요'
          : dayjs(today).format('M월 D일 dddd');
  return (
    <View
      className="items-center gap-1 rounded-3xl px-5 py-5"
      style={{ backgroundColor: tint.bg }}
    >
      <Icon as={PartyPopper} size={36} strokeWidth={1.75} color={tint.fg} />
      <Text
        weight="700"
        size={22}
        className="mt-1 text-center"
        style={{ color: tint.fg }}
      >
        {`오늘은 ${withIeyo(todayLabel(item, today) ?? item.title)}!`}
      </Text>
      <Text size={13} className="text-center" style={{ color: tint.fg }}>
        {line}
      </Text>
      {all ? (
        <View className="mt-1 items-center">
          <SpaceTag spaceId={spaceId} />
        </View>
      ) : null}
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          // 고르는 화면은 지금 공간의 목록을 보여준다
          enterSpaceOf(spaceId);
          router.push({
            pathname: '/anniversary/plan',
            params: { day: today },
          });
        }}
        className="mt-3 h-11 items-center justify-center rounded-full px-6 active:opacity-80"
        style={{ backgroundColor: tint.fg }}
      >
        <Text weight="600" size={15} style={{ color: tint.bg }}>
          이날 뭐 할까요?
        </Text>
      </Pressable>
    </View>
  );
}
