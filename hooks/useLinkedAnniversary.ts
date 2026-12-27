import type { Anniversary } from '@/lib/anniversary/types';
import type { BucketItem } from '@/lib/bucket/types';
import { useAnniversaryStore } from '@/store/useAnniversaryStore';

type Linked = { spaceKey: string; anniversary: Anniversary };

/** 이 항목이 연결된 기념일과 그 공간. 연결이 없거나 기념일이 지워졌으면 null */
export function useLinkedAnniversary(
  item: Pick<BucketItem, 'anniversary'>
): Linked | null {
  const id = item.anniversary?.id;
  // 공간마다 따로 두지만 id가 겹치지 않아서 어느 공간 것인지 몰라도 찾을 수 있다
  const spaceKey = useAnniversaryStore((s) =>
    id
      ? Object.keys(s.bySpace).find((key) =>
          s.bySpace[key].some((a) => a.id === id)
        )
      : undefined
  );
  const anniversary = useAnniversaryStore((s) =>
    spaceKey ? s.bySpace[spaceKey]?.find((a) => a.id === id) : undefined
  );
  return spaceKey && anniversary ? { spaceKey, anniversary } : null;
}
