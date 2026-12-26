import { router } from 'expo-router';
import { CalendarDays, ChevronRight } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/atoms';
import type { Upcoming } from '@/lib/bucket/upcoming';
import type { SpecialDate } from '@/lib/specialDays';

import { goalDday } from './goalDday';

/** 버킷리스트 맨 위: 다가오는 일정 한 줄 (누르면 날짜순 모아보기로) */
export function UpcomingCard({
  upcoming,
  special,
  note,
}: {
  upcoming: Upcoming;
  /** 가장 가까운 특별한 날 (설날). 담은 일정보다 먼저 오면 이것을 보여준다 */
  special?: SpecialDate | null;
  /** 가까운 일정 대신 보여줄 말 (전체 보기: 겹치는 날) */
  note?: string;
}) {
  if (upcoming.total === 0 && !special) return null;
  const { next, overdue } = upcoming;
  const specialFirst = special && (!next || special.date < next.goal!.date);
  const detail = specialFirst
    ? `${special.title} · ${goalDday(special.date)}`
    : next
      ? `${next.title} · ${goalDday(next.goal!.date)}`
      : `날짜가 지난 것 ${overdue.length}개`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="다가오는 일정 보기"
      onPress={() => router.push('/upcoming')}
      className="flex-row items-center gap-3 rounded-2xl p-4 bg-accent active:opacity-80"
    >
      <Icon as={CalendarDays} size={18} className="text-primary" />
      <View className="flex-1 gap-0.5">
        <Text weight="700" size={15}>
          다가오는 일정{upcoming.total > 0 ? ` · ${upcoming.total}` : ''}
        </Text>
        <Text variant="muted" size={12} numberOfLines={1}>
          {note ?? detail}
          {(note || next || specialFirst) && overdue.length > 0
            ? ` · 지난 것 ${overdue.length}개`
            : ''}
        </Text>
      </View>
      <Icon as={ChevronRight} size={16} className="text-muted-foreground" />
    </Pressable>
  );
}
