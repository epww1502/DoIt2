import { router } from 'expo-router';
import { ChevronRight, Pin } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/atoms';
import { SpaceTag } from '@/components/space/SpaceTag';
import { ANNIVERSARY_STYLE } from '@/constants/anniversaryStyle';
import { useThemeMode } from '@/contexts/ThemeModeContext';
import { useAllSpacesOn } from '@/hooks/useAllSpaces';
import type { PlacedAnniversary } from '@/hooks/useAnniversaries';
import {
  headline,
  headlineChip,
  todayLabel,
  upcomingDates,
} from '@/lib/anniversary/dates';
import { LOCAL_KEY } from '@/store/useBucketStore';

/** 전체 보기에서 공간마다 하나씩 올려 둔 것이 목록을 밀어내지 않게 */
const MAX_LINES = 2;

/**
 * 홈에 보일 것. 오늘인 것 하나(big)를 맨 위에, 그 아래에 맨 위에 두기로 한 것. 모두 한 줄씩.
 * 정기 모임은 자주 돌아와서 맨 위에 두기로 한 것만 오늘 줄로 보여준다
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
      {big ? (
        <AnniversaryLine
          placed={big}
          today={today}
          isToday
          // 축하 화면: 오늘 하기로 한 것, 이날 뭐 할까요, 자랑이 다 있다
          onPress={() =>
            router.push({
              pathname: '/anniversary/celebrate',
              params: { id: big.item.id, space: big.spaceId ?? LOCAL_KEY },
            })
          }
        />
      ) : null}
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
  isToday = false,
  onPress,
}: {
  placed: PlacedAnniversary;
  today: string;
  /** 모아보기: 화살표 대신 핀 */
  pin?: boolean;
  /** 홈의 오늘 줄: '오늘은 지수 생일' */
  isToday?: boolean;
  onPress: () => void;
}) {
  const all = useAllSpacesOn();
  const { colorScheme } = useThemeMode();
  const {
    icon,
    ramp,
    filledInDark,
    chip: chipRamp,
  } = ANNIVERSARY_STYLE[item.kind];
  const tint = ramp[colorScheme];
  const chipTint = chipRamp?.[colorScheme];
  const title = isToday
    ? `오늘은 ${todayLabel(item, today) ?? item.title}`
    : headline(item, today);
  const chip = isToday ? 'D-DAY' : headlineChip(item, today);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${chip}`}
      onPress={onPress}
      className="h-14 flex-row items-center gap-2 rounded-2xl px-4 active:opacity-80"
      style={{ backgroundColor: tint.bg }}
    >
      <Icon
        as={icon}
        size={18}
        color={tint.fg}
        fill={filledInDark && colorScheme === 'dark' ? tint.fg : 'none'}
      />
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
      <View
        className="rounded-full bg-background px-2.5 py-1"
        style={chipTint && { backgroundColor: chipTint.bg }}
      >
        <Text weight="600" size={12} style={{ color: (chipTint ?? tint).fg }}>
          {chip}
        </Text>
      </View>
      <Icon as={pin ? Pin : ChevronRight} size={16} color={tint.fg} />
    </Pressable>
  );
}
