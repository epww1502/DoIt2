import { useEffect, useState } from 'react';

import { noteFailure } from '@/lib/connection';
import type { YearSocial } from '@/lib/bucket/yearReport';
import { supabase } from '@/lib/supabase/client';

/** 한 표에서 받을 줄 수 한도 (한 해 공간 하나에 이보다 많을 일은 드물다) */
const LIMIT = 5000;

/**
 * 한 해 동안 공간에서 사람마다 남긴 흔적 (하고 싶어요, 댓글, 반응). 리포트의 '우리 역할'에 쓴다.
 * - 'loading': 받는 중
 * - null: 나만 보기이거나 받지 못했다 (리포트는 담기·기록만으로 판정한다)
 */
export function useYearSocial(
  spaceId: string | null,
  year: number | null
): YearSocial | null | 'loading' {
  const key = spaceId && year ? `${spaceId}:${year}` : null;
  // 받은 결과는 어느 공간·해의 것인지와 함께 둔다 (바뀌면 다시 '받는 중')
  const [result, setResult] = useState<{
    key: string;
    value: YearSocial | null;
  } | null>(null);

  useEffect(() => {
    if (!key || !spaceId || !year) return;
    let alive = true;
    const from = `${year}-01-01T00:00:00+09:00`;
    const to = `${year + 1}-01-01T00:00:00+09:00`;
    const rows = (
      table:
        'item_wants' | 'item_comments' | 'item_reactions' | 'comment_reactions'
    ) =>
      supabase
        .from(table)
        .select(table === 'item_wants' ? 'user_id,item_id' : 'user_id')
        .eq('space_id', spaceId)
        .gte('created_at', from)
        .lt('created_at', to)
        .limit(LIMIT);
    void Promise.all([
      rows('item_wants'),
      rows('item_comments'),
      rows('item_reactions'),
      rows('comment_reactions'),
    ]).then((results) => {
      if (!alive) return;
      const failed = results.find((r) => r.error);
      if (failed) {
        noteFailure(failed.error);
        setResult({ key, value: null });
        return;
      }
      const [wants, comments, reactions, commentReactions] = results.map(
        (r) =>
          (r.data ?? []) as unknown as { user_id: string; item_id?: string }[]
      );
      setResult({
        key,
        value: {
          wants: wants.map((w) => ({
            user_id: w.user_id,
            item_id: w.item_id!,
          })),
          chats: [...comments, ...reactions, ...commentReactions],
        },
      });
    });
    return () => {
      alive = false;
    };
  }, [key, spaceId, year]);

  if (!key) return null;
  return result?.key === key ? result.value : 'loading';
}
