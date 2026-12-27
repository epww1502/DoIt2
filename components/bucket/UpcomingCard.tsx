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
  total = upcoming.total,
  anniversary = null,
}: {
  upcoming: Upcoming;
  /** 가장 가까운 특별한 날 (설날). 담은 일정보다 먼저 오면 이것을 보여준다 */
  special?: SpecialDate | null;
  /** 가까운 일정 대신 보여줄 말 (전체 보기: 겹치는 날) */
  note?: string;
  /** 기념일까지 센 수 (없으면 버킷리스트 일정 수) */
  total?: number;
  /** 같이 보여줄 가장 가까운 기념일 ('지우 생일 D-10')과 그 색 */
  anniversary?: { text: string; date: string; color: string } | null;
}) {
  if (total === 0 && !special) return null;
  const { next, overdue } = upcoming;
  // 담은 일정과 기념일보다 먼저 올 때만 특별한 날을 앞세운다
  const specialFirst =
    special &&
    (!next || special.date < next.goal!.date) &&
    (!anniversary || special.date < anniversary.date);
  const detail = specialFirst
    ? `${special.title} · ${goalDday(special.date)}`
    : next
      ? `${next.title} · ${goalDday(next.goal!.date)}`
      : anniversary || overdue.length === 0
        ? ''
        : `날짜가 지난 것 ${overdue.length}개`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="다가오는 일정 보기"
      onPress={() => router.push('/upcoming')}
      className="flex-row items-center gap-3 rounded-2xl px-4 py-3 bg-accent active:opacity-80"
    >
      <Icon as={CalendarDays} size={18} className="text-primary" />
      <View className="flex-1 flex-row items-center gap-2">
        <Text weight="700" size={14}>
          다가오는 일정
        </Text>
        <Text variant="muted" size={13} numberOfLines={1} className="flex-1">
          {note ?? detail}
          {anniversary && !note ? (
            <Text size={13} weight="600" style={{ color: anniversary.color }}>
              {`${detail ? ' · ' : ''}${anniversary.text}`}
            </Text>
          ) : null}
          {(note || next || anniversary || specialFirst) && overdue.length > 0
            ? ` · 지난 것 ${overdue.length}개`
            : ''}
        </Text>
      </View>
      <Icon as={ChevronRight} size={16} className="text-muted-foreground" />
    </Pressable>
  );
}
