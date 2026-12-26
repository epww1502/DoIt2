import { router } from 'expo-router';
import { CalendarDays, ChevronRight } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/atoms';
import type { Upcoming } from '@/lib/bucket/upcoming';

import { goalDday } from './goalDday';

/** 버킷리스트 맨 위: 다가오는 일정 한 줄 (누르면 날짜순 모아보기로) */
export function UpcomingCard({
  upcoming,
  note,
  total = upcoming.total,
  anniversary = null,
}: {
  upcoming: Upcoming;
  /** 가까운 일정 대신 보여줄 말 (전체 보기: 겹치는 날) */
  note?: string;
  /** 기념일까지 센 수 (없으면 버킷리스트 일정 수) */
  total?: number;
  /** 같이 보여줄 가장 가까운 기념일 ('지우 생일 D-10')과 그 색 */
  anniversary?: { text: string; color: string } | null;
}) {
  if (total === 0) return null;
  const { next, overdue } = upcoming;
  const detail = next
    ? `${next.title} · ${goalDday(next.goal!.date)}`
    : anniversary || overdue.length === 0
      ? ''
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
          다가오는 일정 · {total}
        </Text>
        <Text variant="muted" size={12} numberOfLines={1}>
          {note ?? detail}
          {anniversary && !note ? (
            <Text size={12} weight="600" style={{ color: anniversary.color }}>
              {`${detail ? ' · ' : ''}${anniversary.text}`}
            </Text>
          ) : null}
          {(note || next || anniversary) && overdue.length > 0
            ? ` · 지난 것 ${overdue.length}개`
            : ''}
        </Text>
      </View>
      <Icon as={ChevronRight} size={16} className="text-muted-foreground" />
    </Pressable>
  );
}
