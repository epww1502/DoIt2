import dayjs from 'dayjs';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/atoms';
import { ANNIVERSARY_STYLE } from '@/constants/anniversaryStyle';
import { useLinkedAnniversary } from '@/hooks/useLinkedAnniversary';
import type { BucketItem } from '@/lib/bucket/types';
import { showAlert } from '@/lib/dialog';
import { useBucketStore } from '@/store/useBucketStore';

/** 항목 화면: 어느 기념일에 하기로 했는지. 누르면 그 기념일로 */
export function LinkedAnniversaryCard({ item }: { item: BucketItem }) {
  const updateItem = useBucketStore((s) => s.updateItem);
  const linked = useLinkedAnniversary(item);
  const link = item.anniversary;
  if (!linked || !link) return null;
  const { spaceKey, anniversary } = linked;
  const name =
    link.label === anniversary.title
      ? anniversary.title
      : `${anniversary.title} · ${link.label}`;

  const unlink = () =>
    showAlert(
      '기념일 연결을 풀까요?',
      '이 버킷리스트와 목표 날짜는 그대로 있어요.',
      [
        { text: '닫기', style: 'cancel' },
        {
          text: '연결 풀기',
          onPress: () => updateItem(item.id, { anniversary: null }),
        },
      ]
    );

  return (
    <View className="flex-row items-center gap-3 rounded-2xl p-4 bg-accent">
      <Icon
        as={ANNIVERSARY_STYLE[anniversary.kind].icon}
        size={18}
        className="text-primary"
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name}, 기념일 보기`}
        onPress={() =>
          router.push({
            pathname: '/anniversary/edit',
            params: { id: anniversary.id, space: spaceKey },
          })
        }
        className="flex-1 gap-0.5 active:opacity-70"
      >
        <Text weight="600" size={15} numberOfLines={1}>
          {name}
        </Text>
        <Text variant="muted" size={12}>
          {`${dayjs(link.date).format('YYYY년 M월 D일')} 기념일에 ${item.done ? '한 것' : '할 것'}`}
        </Text>
      </Pressable>
      {!item.done ? (
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={unlink}
          className="rounded-full bg-background px-3 py-1.5 active:opacity-70"
        >
          <Text weight="600" size={12} className="text-muted-foreground">
            연결 풀기
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
