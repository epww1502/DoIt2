import { router } from 'expo-router';
import { Check, ChevronRight, MessageCircle } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Icon, Text } from '@/components/atoms';
import { ANNIVERSARY_STYLE } from '@/constants/anniversaryStyle';
import { SOFT_SHADOW } from '@/constants/shadow';
import { ItemIcon } from '@/components/bucket/ItemIcon';
import { useLinkedAnniversary } from '@/hooks/useLinkedAnniversary';
import {
  dayCount,
  getCategory,
  isInProgress,
  itemTodos,
  KIND_META,
  settingTag,
  type BucketItem,
} from '@/lib/bucket/types';

import { todayKey } from '@/lib/date';
import { cn } from '@/lib/utils';

import { goalDday, goalPassed } from './goalDday';
import { Selectable } from './Selectable';
import { WantPill, type WantProps } from './WantButton';

export type SelectionProps = {
  selecting: boolean;
  selected: boolean;
  onLongPress: () => void;
  onToggle: () => void;
};

type RowProps = {
  item: BucketItem;
  want?: WantProps;
  /** 눌렀을 때 (없으면 항목 화면을 연다) */
  onOpen?: () => void;
  /** 어느 공간 것인지 (전체 보기) */
  tag?: ReactNode;
} & SelectionProps;

const openItem = (item: BucketItem) =>
  router.push({ pathname: '/item/[id]', params: { id: item.id } });

/** 버킷리스트 목록의 한 줄. 길게 누르면 여러 개 고르기 */
export function BucketRow({ item, want, onOpen, tag, ...selection }: RowProps) {
  const category = getCategory(item.category);
  const linked = useLinkedAnniversary(item);
  const meta = [
    // 전체 보기에서는 이름표가 들어갈 자리를 만들려고 탐방·도전을 뺀다
    tag ? null : KIND_META[item.kind].label,
    category.label,
    settingTag(item.setting),
    item.location,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Selectable
      {...selection}
      onPress={onOpen ?? (() => openItem(item))}
      className="flex-row items-center gap-3 rounded-2xl border border-border bg-card p-4 active:opacity-70"
      style={SOFT_SHADOW}
    >
      <ItemIcon item={item} size={48} iconSize={22} />
      <View className="flex-1 gap-1 pr-2">
        {/* 제목은 두 줄까지 다 보이고, 배지는 아랫줄로 내린다 */}
        <Text weight="600" size={16} numberOfLines={2}>
          {item.title}
        </Text>
        <View className="flex-row items-center gap-1.5">
          {/* 어느 공간 것인지 훑어보기 쉽게 늘 맨 앞에 */}
          {tag}
          <StartedBadge item={item} />
          <GoalBadge item={item} />
          <AnniversaryBadge item={item} />
          <TodoBadge item={item} />
          {/* 이름표에 기념일 배지까지 있으면 한 글자만 남아서 뺀다 */}
          {tag && linked ? null : (
            <Text
              variant="muted"
              size={13}
              numberOfLines={1}
              className="shrink"
            >
              {meta}
            </Text>
          )}
        </View>
        <TodoProgress item={item} />
      </View>
      {/* 고르기 모드에서는 체크 동그라미가 그 자리에 나온다 */}
      {!selection.selecting ? (
        <View className="flex-row items-center gap-2">
          {want ? <WantPill {...want} /> : null}
          <CommentBadge count={item.commentCount} />
          <Icon as={ChevronRight} size={20} className="text-muted-foreground" />
        </View>
      ) : null}
    </Selectable>
  );
}

/** 할 것이 있으면 제목 옆에 '✓ 2/4' */
function TodoBadge({ item }: { item: BucketItem }) {
  const todos = itemTodos(item);
  if (todos.length === 0) return null;
  const done = todos.filter((t) => t.done).length;
  return (
    <View className="flex-row items-center gap-0.5 rounded-full px-1.5 py-0.5 bg-accent">
      <Icon as={Check} size={11} strokeWidth={3} className="text-primary" />
      <Text weight="700" size={12} className="text-primary">
        {done}/{todos.length}
      </Text>
    </View>
  );
}

/** 할 것이 있으면 설명 아래 얇은 진행 막대 */
function TodoProgress({ item }: { item: BucketItem }) {
  const todos = itemTodos(item);
  if (todos.length === 0) return null;
  const ratio = todos.filter((t) => t.done).length / todos.length;
  return (
    <View className="mt-1.5 h-1 overflow-hidden rounded-full bg-accent">
      <View
        className="h-full rounded-full bg-primary"
        style={{ width: `${Math.round(ratio * 100)}%` }}
      />
    </View>
  );
}

/** 간단히 보기: 이모지 + 제목 한 줄 (촘촘하게) */
export function BucketRowCompact({
  item,
  want,
  onOpen,
  tag,
  ...selection
}: RowProps) {
  return (
    <Selectable
      {...selection}
      onPress={onOpen ?? (() => openItem(item))}
      className="flex-row items-center gap-2.5 rounded-xl border border-border bg-card px-3 py-2.5 active:opacity-70"
      style={SOFT_SHADOW}
    >
      <ItemIcon item={item} size={24} iconSize={13} bare />
      <Text weight="500" size={15} numberOfLines={1} className="flex-shrink">
        {item.title}
      </Text>
      {/* 제목이 길면 제목을 줄인다 (배지가 밀려나 옆 글자와 겹치지 않게) */}
      <View
        className={cn(
          'shrink-0 grow flex-row items-center gap-1.5',
          tag ? 'pr-2' : 'pr-6'
        )}
      >
        {tag}
        <StartedBadge item={item} />
        <GoalBadge item={item} />
        {/* 전체 보기에서는 제목 자리가 모자라서 뺀다 */}
        {tag ? null : <AnniversaryBadge item={item} />}
      </View>
      {!selection.selecting ? (
        <View className="flex-row items-center gap-2">
          {want ? <WantPill {...want} /> : null}
          <CommentBadge count={item.commentCount} />
          <Text size={11} className="text-muted-foreground">
            {settingTag(item.setting)}
          </Text>
        </View>
      ) : null}
    </Selectable>
  );
}

/** 시작하기를 눌러 진행 중이면 제목 옆에 '진행 중' */
function StartedBadge({ item }: { item: BucketItem }) {
  if (!isInProgress(item)) return null;
  return (
    <View className="rounded-full bg-primary px-2 py-0.5">
      <Text weight="700" size={12} className="text-primary-foreground">
        {Math.max(dayCount(item.started!.date, todayKey()), 1)}일째
      </Text>
    </View>
  );
}

/** 목표 날짜가 있으면 제목 옆에 작은 D-day (지났으면 회색) */
function GoalBadge({ item }: { item: BucketItem }) {
  if (!item.goal || item.done) return null;
  const passed = goalPassed(item.goal.date);
  return (
    <View
      className={cn(
        'rounded-full px-2 py-0.5',
        passed ? 'bg-muted' : 'bg-accent'
      )}
    >
      <Text
        weight="700"
        size={12}
        className={passed ? 'text-muted-foreground' : 'text-primary'}
      >
        {goalDday(item.goal.date)}
      </Text>
    </View>
  );
}

/** 기념일에 하기로 한 것이면 '1주년' (긴 이름은 줄인다) */
function AnniversaryBadge({ item }: { item: BucketItem }) {
  const linked = useLinkedAnniversary(item);
  if (!linked || item.done) return null;
  return (
    <View
      className="flex-row items-center gap-1 rounded-full px-2 py-0.5 bg-accent"
      // 자리가 모자라면 아이콘과 한두 글자는 남기고 줄인다
      style={{ maxWidth: 110, minWidth: 48, flexShrink: 1 }}
    >
      <View className="shrink-0">
        <Icon
          as={ANNIVERSARY_STYLE[linked.anniversary.kind].icon}
          size={11}
          className="text-primary"
        />
      </View>
      <Text
        weight="700"
        size={12}
        numberOfLines={1}
        className="shrink text-primary"
      >
        {item.anniversary!.label}
      </Text>
    </View>
  );
}

/** 말풍선 안에 댓글 수 (10개부터는 9+). 댓글이 없으면 그리지 않는다 */
export function CommentBadge({ count }: { count?: number }) {
  if (!count) return null;
  const label = count > 9 ? '9+' : String(count);
  return (
    <View
      accessibilityLabel={`댓글 ${count}개`}
      className="items-center justify-center"
      style={{ width: 26, height: 26 }}
    >
      <Icon
        as={MessageCircle}
        size={26}
        strokeWidth={1.25}
        className="text-muted-foreground"
      />
      {/* 제목 글씨체는 숫자가 줄 위쪽으로 치우쳐서, 가운데에 오는 본문 글씨체(500)를 쓴다 */}
      <View className="absolute inset-0 items-center justify-center">
        <Text
          weight="500"
          size={label.length > 1 ? 8 : 10}
          className="text-muted-foreground"
        >
          {label}
        </Text>
      </View>
    </View>
  );
}
