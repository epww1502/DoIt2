import { router } from 'expo-router';
import { CalendarHeart } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AnniversaryLine } from '@/components/anniversary/HomeAnniversaries';
import { KindIcon } from '@/components/anniversary/KindIcon';
import { Button, NavBar, Text } from '@/components/atoms';
import { BottomBar } from '@/components/bucket/BottomBar';
import { EmptyState } from '@/components/bucket/EmptyState';
import { AddToSheet } from '@/components/space/AddToSheet';
import { SpaceTag } from '@/components/space/SpaceTag';
import { enterSpaceOf, useAllSpacesOn } from '@/hooks/useAllSpaces';
import {
  useAnniversaries,
  type PlacedAnniversary,
} from '@/hooks/useAnniversaries';
import {
  dayLabel,
  dday,
  nextOfEachRule,
  ruleLabel,
  type Occurrence,
} from '@/lib/anniversary/dates';
import { todayKey } from '@/lib/date';
import { anniversaryKey } from '@/store/useAnniversaryStore';

type Row = { placed: PlacedAnniversary; next: Occurrence };

const openEdit = ({ spaceId, item }: PlacedAnniversary) =>
  router.push({
    pathname: '/anniversary/edit',
    params: { id: item.id, space: anniversaryKey(spaceId) },
  });

/** 기념일 모아보기: 맨 위에 두기로 한 것, 그 아래 가까운 날부터 (전체 보기면 모든 공간 것) */
export default function AnniversariesScreen() {
  const all = useAllSpacesOn();
  const placed = useAnniversaries();
  const today = todayKey();
  const [adding, setAdding] = useState(false);

  const pinned = placed.filter((p) => p.item.pinned);
  const rows = placed
    .flatMap((p): Row[] =>
      nextOfEachRule(p.item, today).map((next) => ({ placed: p, next }))
    )
    // 맨 위 줄에 이미 나온 것은 빼고, 날을 세는 것(1000일, 3주년)만 다시 보여준다
    .filter(
      ({ placed: { item }, next }) => !item.pinned || next.label !== item.title
    )
    .sort((a, b) => (a.next.date < b.next.date ? -1 : 1));
  const past = placed
    .filter(
      ({ item }) => !item.pinned && nextOfEachRule(item, today).length === 0
    )
    .sort((a, b) => (a.item.date > b.item.date ? -1 : 1));

  const add = () => (all ? setAdding(true) : router.push('/anniversary/new'));

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-background">
      <NavBar title="기념일" />
      {placed.length === 0 ? (
        <EmptyState
          icon={CalendarHeart}
          title="아직 기념일이 없어요"
          description={
            '사귄 날, 생일, 정기 모임을 담아 두면\n다가올 때 알려줘요.'
          }
        />
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerClassName="gap-3 px-5 pb-8 pt-2"
        >
          {pinned.map((p) => (
            <AnniversaryLine
              key={p.item.id}
              placed={p}
              today={today}
              pin
              onPress={() => openEdit(p)}
            />
          ))}
          {rows.map(({ placed: p, next }) => {
            const { item } = p;
            const repeats =
              next.label === item.title && item.rules.length === 1
                ? ruleLabel(item.rules[0], item.date)
                : null;
            const day = dayLabel(next.date, today);
            return (
              <AnniversaryRow
                key={`${item.id}:${next.date}`}
                placed={p}
                tagged={all}
                title={next.label}
                detail={
                  // '매년 3월 14일'이면 날짜를 또 쓰지 않는다
                  repeats
                    ? item.rules[0].type === 'year' && !item.rules[0].nth
                      ? repeats
                      : `${repeats} · ${day}`
                    : day
                }
                left={dday(next.date, today)}
              />
            );
          })}
          {past.length > 0 ? (
            <>
              <Text weight="700" size={15} className="mt-3">
                지난 날
              </Text>
              {past.map((p) => (
                <AnniversaryRow
                  key={p.item.id}
                  placed={p}
                  tagged={all}
                  title={p.item.title}
                  detail={dayLabel(p.item.date, today)}
                  left={dday(p.item.date, today)}
                />
              ))}
            </>
          ) : null}
        </ScrollView>
      )}
      <BottomBar>
        <Button label="기념일 추가" onPress={add} />
      </BottomBar>
      <AddToSheet
        visible={adding}
        onClose={() => setAdding(false)}
        onPick={(spaceId) => {
          setAdding(false);
          enterSpaceOf(spaceId);
          router.push('/anniversary/new');
        }}
      />
    </SafeAreaView>
  );
}

function AnniversaryRow({
  placed,
  tagged,
  title,
  detail,
  left,
}: {
  placed: PlacedAnniversary;
  /** 전체 보기: 어느 공간 것인지 */
  tagged: boolean;
  title: string;
  detail: string;
  left: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${detail}, ${left}`}
      onPress={() => openEdit(placed)}
      className="flex-row items-center gap-3 rounded-2xl border border-border bg-card p-4 active:opacity-80"
    >
      <KindIcon kind={placed.item.kind} />
      <View className="flex-1 gap-0.5">
        <View className="flex-row items-center gap-2">
          <Text weight="700" size={16} numberOfLines={1} className="shrink">
            {title}
          </Text>
          {tagged ? <SpaceTag spaceId={placed.spaceId} /> : null}
        </View>
        <Text variant="muted" size={13} numberOfLines={1}>
          {detail}
        </Text>
      </View>
      <Text weight="700" size={16} className="text-primary">
        {left}
      </Text>
    </Pressable>
  );
}
