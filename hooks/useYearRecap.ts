import { useMemo } from 'react';

import { useReviewCtx } from '@/hooks/useReviewCtx';
import { itemStatus, viewForMe } from '@/lib/bucket/reviews';
import { buildYearRecap, recapYear, recapYears } from '@/lib/bucket/yearRecap';
import { useBucketStore } from '@/store/useBucketStore';

/**
 * '올해의 우리'에 쓸 한 해 돌아보기 (내 기준으로 본 기록). 볼 기록이 없으면 recap이 null.
 * picked: 고른 해. 안 골랐거나 그해 기록이 없으면 처음 보여줄 해
 */
export function useYearRecap(picked?: number | null) {
  const items = useBucketStore((s) => s.items);
  const reviewCtx = useReviewCtx();

  const done = useMemo(
    () =>
      items
        .filter((it) => itemStatus(it, reviewCtx) === 'done')
        .map((it) => viewForMe(it, reviewCtx)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, reviewCtx.userId, reviewCtx.inSpace]
  );
  const years = useMemo(() => recapYears(done, new Date()), [done]);
  const year =
    picked && years.includes(picked) ? picked : recapYear(done, new Date());
  const recap = useMemo(
    () => (year ? buildYearRecap(done, year) : null),
    [done, year]
  );
  return { year, years, recap };
}
