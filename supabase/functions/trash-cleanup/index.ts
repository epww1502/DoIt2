// 휴지통 정리: 지운 지 48시간이 지난 항목을 사진과 함께 영영 지운다. 되돌릴 수 없다.
// 데이터베이스의 예약 작업(pg_cron)이 한 시간마다 부른다.
// 배포된 버전과 같은 코드다. 바꾸면 Supabase MCP deploy_edge_function 또는 supabase CLI로 다시 배포한다.
//
// 요청에서 아무것도 받지 않고 이미 사라졌어야 할 것만 지우므로, 누가 불러도 정해진 정리를 할 뿐이다
// (그래서 로그인 없이 부를 수 있게 배포한다: verify_jwt false).
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

import { photoPathsIn } from './paths.ts';

/** 휴지통에 남아 있는 시간 (앱 lib/trash.ts의 TRASH_HOURS와 같게) */
const TRASH_HOURS = 48;
/** 한 번에 지우는 수. 남으면 다음 시간에 이어서 지운다 */
const BATCH = 100;

const admin = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false, autoRefreshToken: false } }
);

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** 그 공간에서 아직 쓰는 사진: 남아 있는 항목·평가와, 아직 되살릴 수 있는 휴지통 항목 */
async function photosInUse(spaceId: string, cutoff: string) {
  const [items, reviews, trash] = await Promise.all([
    admin.from('bucket_items').select('*').eq('space_id', spaceId),
    admin.from('item_reviews').select('*').eq('space_id', spaceId),
    admin
      .from('trashed_items')
      .select('snapshot')
      .eq('space_id', spaceId)
      .gte('deleted_at', cutoff),
  ]);
  const error = items.error ?? reviews.error ?? trash.error;
  if (error) throw error;
  return new Set(photoPathsIn([items.data, reviews.data, trash.data], spaceId));
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const cutoff = new Date(Date.now() - TRASH_HOURS * 3600_000).toISOString();
  const { data: rows, error } = await admin
    .from('trashed_items')
    .select('id, space_id, snapshot')
    .lt('deleted_at', cutoff)
    .order('deleted_at', { ascending: true })
    .limit(BATCH);
  if (error) return json({ error: 'read_failed' }, 500);

  const bySpace = new Map<string, typeof rows>();
  for (const row of rows) {
    bySpace.set(row.space_id, [...(bySpace.get(row.space_id) ?? []), row]);
  }

  let failed = 0;
  for (const [spaceId, expired] of bySpace) {
    try {
      const used = await photosInUse(spaceId, cutoff);
      const paths = photoPathsIn(
        expired.map((r) => r.snapshot),
        spaceId
      ).filter((path) => !used.has(path));
      // 사진부터 지운다. 여기서 실패하면 행이 남아 다음 시간에 다시 한다
      for (let i = 0; i < paths.length; i += 100) {
        const { error: photoError } = await admin.storage
          .from('photos')
          .remove(paths.slice(i, i + 100));
        if (photoError) throw photoError;
      }
      const { error: rowError } = await admin
        .from('trashed_items')
        .delete()
        .in(
          'id',
          expired.map((r) => r.id)
        )
        .lt('deleted_at', cutoff);
      if (rowError) throw rowError;
    } catch (e) {
      failed += expired.length;
      console.error('[trash-cleanup]', spaceId, e);
    }
  }
  return json({ ok: failed === 0 }, failed === 0 ? 200 : 500);
});
