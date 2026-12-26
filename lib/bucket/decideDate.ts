import { runLabel } from '@/lib/bucket/dateVotes';
import type { BucketItem, GoalRemind } from '@/lib/bucket/types';
import { showAlert } from '@/lib/dialog';
import { hapticSuccess } from '@/lib/haptics';
import { useBucketStore } from '@/store/useBucketStore';

/** 목표 날짜를 처음 정할 때 알림 시점 */
export const DEFAULT_REMIND: GoalRemind[] = ['week', 'day'];

/**
 * 그 기간으로 정할지 묻고, 정하면 목표 날짜로 넣는다.
 * 목표 날짜는 하루만 둘 수 있어서 기간이면 시작하는 날로, 마지막 날은 until에 둔다.
 * 같이 갈 날 표(DateVoteCard)와 '모두 되는 날' 알림을 눌렀을 때 같이 쓴다
 */
export function askDecideDate({
  item,
  from,
  to = from,
  clearVotes,
  onDone,
}: {
  item: BucketItem;
  from: string;
  to?: string;
  /** 정하면 고른 날짜 표를 비운다 */
  clearVotes: (itemId: string) => Promise<unknown> | void;
  onDone?: () => void;
}) {
  showAlert(
    `${runLabel(from, to)}로 정할까요?`,
    from === to
      ? '목표 날짜로 정하고, 그 전에 알려 드려요. 고른 날짜 표는 비워져요.'
      : '이 기간을 목표로 정하고, 시작하기 전에 알려 드려요. 고른 날짜 표는 비워져요.',
    [
      { text: '취소', style: 'cancel' },
      {
        text: '이 날로 정하기',
        onPress: () => {
          useBucketStore.getState().updateItem(item.id, {
            goal: {
              date: from,
              // 기간으로 정했으면 마지막 날도 (캘린더·날씨·기록 알림에 쓴다)
              until: to > from ? to : null,
              remind: item.goal?.remind.length
                ? item.goal.remind
                : DEFAULT_REMIND,
            },
          });
          void clearVotes(item.id);
          hapticSuccess();
          onDone?.();
        },
      },
    ]
  );
}
