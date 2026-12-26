import { useMemo } from 'react';

import { useAllSpaceList, useAllSpacesOn } from '@/hooks/useAllSpaces';
import type { Anniversary } from '@/lib/anniversary/types';
import { hasCoupleDay, yearlyDays } from '@/lib/anniversary/yearly';
import {
  anniversaryKey,
  useAnniversaryStore,
} from '@/store/useAnniversaryStore';
import { useBucketStore } from '@/store/useBucketStore';
import { useSettingsStore } from '@/store/useSettingsStore';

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

/**
 * 다가오는 일정에 섞을 기념일: 넣어 둔 것에 해마다 오는 날(설날·어버이날)을 더한다.
 * 설정에서 끄면 넣어 둔 것만. 연인 기념일이 있으면 발렌타인데이 같은 날도
 */
export function useWithYearlyDays(list: Anniversary[]): Anniversary[] {
  const on = useSettingsStore((s) => s.yearlyDays);
  return useMemo(
    () =>
      on ? [...list, ...yearlyDays({ couple: hasCoupleDay(list) })] : list,
    [on, list]
  );
}
