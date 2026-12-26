import { useMemo } from 'react';

import { useAllSpaceList, useAllSpacesOn } from '@/hooks/useAllSpaces';
import type { Anniversary } from '@/lib/anniversary/types';
import {
  anniversaryKey,
  useAnniversaryStore,
} from '@/store/useAnniversaryStore';
import { useBucketStore } from '@/store/useBucketStore';

/** 기념일과 그것이 있는 곳 (null이면 '나만 보기') */
export type PlacedAnniversary = { spaceId: string | null; item: Anniversary };

/** 지금 공간의 기념일. 전체 보기면 모든 공간 것 */
export function useAnniversaries(): PlacedAnniversary[] {
  const all = useAllSpacesOn();
  const spaces = useAllSpaceList();
  const current = useBucketStore((s) => s.spaceId);
  const bySpace = useAnniversaryStore((s) => s.bySpace);
  return useMemo(() => {
    const ids = all ? [null, ...spaces.map((s) => s.id)] : [current];
    return ids.flatMap((spaceId) =>
      (bySpace[anniversaryKey(spaceId)] ?? []).map((item) => ({
        spaceId,
        item,
      }))
    );
  }, [all, spaces, current, bySpace]);
}
