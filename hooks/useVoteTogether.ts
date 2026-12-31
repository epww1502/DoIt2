import { runOnSheetHide } from '@/components/atoms/SheetModal';
import type { BucketItem } from '@/lib/bucket/types';
import { openDateSheet } from '@/lib/bucket/wantAsk';
import { useBucketStore } from '@/store/useBucketStore';
import { useSpace } from '@/store/useSpaceStore';

/** 날짜 정하기 창 아래의 '같이 고르기' 버튼. 둘 이상 쓰는 공간에서만 나온다 */
export function useVoteTogether(item: BucketItem, closeSheet: () => void) {
  const spaceId = useBucketStore((s) => s.spaceId);
  const count = useSpace(spaceId)?.memberCount ?? 1;
  if (!spaceId || count < 2) return undefined;
  return {
    label: `${count === 2 ? '둘 다' : '모두'} 되는 날 같이 고르기`,
    onPress: () => {
      closeSheet();
      runOnSheetHide(() =>
        openDateSheet({ spaceId, itemId: item.id, title: item.title })
      );
    },
  };
}
