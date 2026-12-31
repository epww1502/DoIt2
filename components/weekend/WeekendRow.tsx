import { router } from 'expo-router';
import { ChevronRight, Sparkles } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/atoms';
import { Face, type FacePerson } from '@/components/space/Faces';
import { useMemberCount } from '@/hooks/useMemberCount';
import { useSpacePeople } from '@/hooks/useSpacePeople';
import { useWeekend } from '@/hooks/useWeekend';
import type { BucketItem } from '@/lib/bucket/types';
import {
  hasWeekendPlan,
  WEEKEND_MIN,
  weekendMatches,
  weekendOf,
  weekendPool,
  withParticle,
} from '@/lib/bucket/weekend';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useSpaceStore } from '@/store/useSpaceStore';

/** 혼자 쓰는 목록에서 '쉴래요'를 누른 주말 (이 휴대폰에만 남는다) */
export const soloRestKey = (spaceId: string | null, saturday: string) =>
  `weekend:${spaceId ?? 'local'}:${saturday}`;

type RowInfo = { note: string; face: FacePerson | null };

/**
 * 홈의 '이번 주말 뭐 할까요?' 줄에 보일 것. 보일 때가 아니면 null:
 * 목요일~일요일이 아니거나, 고를 것이 모자라거나, 이미 정했거나 쉬기로 했을 때
 */
export function useWeekendRow(
  spaceId: string | null,
  items: BucketItem[],
  today: string
): RowInfo | null {
  const { saturday, open } = weekendOf(today);
  const members = useMemberCount(spaceId);
  const shared = (members ?? 1) >= 2;
  const soloRested = useSettingsStore((s) =>
    s.homeCardsHidden.includes(soloRestKey(spaceId, saturday))
  );
  const me = useSpaceStore((s) => s.userId);
  const people = useSpacePeople(spaceId);
  const wanted =
    open &&
    members !== null &&
    !hasWeekendPlan(items, saturday) &&
    weekendPool(items, saturday).length >= WEEKEND_MIN;
  const { status, state } = useWeekend(
    wanted && shared ? spaceId : null,
    saturday
  );

  if (!wanted) return null;
  if (!shared) {
    return soloRested ? null : { note: '하나 골라 볼까요?', face: null };
  }
  if (status !== 'ready' || state?.resting) return null;
  const pickers = state?.pickers ?? [];
  const others = pickers.filter((id) => id !== me);
  const left = people.filter((p) => !pickers.includes(p.id));
  const mine = pickers.length > others.length;
  if (mine && people.length > 0 && left.length === 0) {
    return {
      note:
        weekendMatches(state!).length > 0
          ? '겹친 게 있어요!'
          : '이번엔 안 겹쳤어요',
      face: null,
    };
  }
  if (mine) {
    return {
      note:
        left.length === 1
          ? `${withParticle(left[0].name, '을', '를')} 기다려요`
          : '다른 사람을 기다려요',
      face: null,
    };
  }
  const face = people.find((p) => p.id === others[0]) ?? null;
  if (others.length === 0) return { note: '같이 골라 볼까요?', face: null };
  return {
    note:
      others.length > 1
        ? `${others.length}명이 골랐어요`
        : `${withParticle(face?.name ?? '멤버', '이', '가')} 골랐어요`,
    face,
  };
}

/** 버킷리스트 맨 위: 이번 주말 같이 고르기 한 줄 ('다가오는 일정'과 같은 모양) */
export function WeekendRow({ note, face }: RowInfo) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`이번 주말 뭐 할까요? ${note}`}
      onPress={() => router.push('/weekend')}
      className="flex-row items-center gap-3 rounded-2xl px-4 py-3 bg-accent active:opacity-80"
    >
      <Icon as={Sparkles} size={18} className="text-primary" />
      <Text weight="700" size={14}>
        이번 주말 뭐 할까요?
      </Text>
      <View className="flex-1 flex-row items-center justify-end gap-2">
        <Text variant="muted" size={13} numberOfLines={1} className="shrink">
          {note}
        </Text>
        {/* 얼굴이 있어도 줄 높이가 그대로이게 */}
        {face ? (
          <View className="-my-1">
            <Face person={face} size={22} />
          </View>
        ) : null}
      </View>
      <Icon as={ChevronRight} size={16} className="text-muted-foreground" />
    </Pressable>
  );
}
