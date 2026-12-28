// 안 쓰는 계정에게 곧 지워진다고 알리기. 데이터베이스의 예약 작업(pg_cron)이 매일 아침 10시에 부른다.
// 정리한 계정의 사진도 7일이 지나면 여기서 지운다. 계정은 지우지 않는다 (운영자가 직접 지운다).
// 배포된 버전과 같은 코드다. 바꾸면 Supabase MCP deploy_edge_function 또는 supabase CLI로 다시 배포한다.
//
// 요청에서 아무것도 받지 않고 한 계정에 한 번만 알리므로, 누가 불러도 정해진 일을 할 뿐이다
// (그래서 로그인 없이 부를 수 있게 배포한다: verify_jwt false).
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

const admin = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false, autoRefreshToken: false } }
);

type Idle = { user_id: string; delete_on: string };
type Folder = { bucket: string; folder: string };

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** 알림을 켜 둔 사람에게만 간다. 못 보낸 사람은 되돌려서 내일 다시 알린다 */
async function warn(accounts: Idle[]) {
  const dayOf = new Map(accounts.map((a) => [a.user_id, a.delete_on]));
  const { data: tokens, error } = await admin
    .from('push_tokens')
    .select('token, user_id')
    .in('user_id', [...dayOf.keys()]);
  if (error) throw error;

  const failed = new Set<string>();
  // Expo는 한 번에 100개까지 받는다
  for (let i = 0; i < tokens.length; i += 100) {
    const chunk = tokens.slice(i, i + 100);
    try {
      const res = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(
          chunk.map((t) => {
            const [, month, day] = dayOf.get(t.user_id)!.split('-').map(Number);
            return {
              to: t.token,
              title: '버킷리스트가 곧 지워져요',
              body: `5개월 동안 앱을 열지 않았어요. 계속 쓰려면 ${month}월 ${day}일 전에 한 번만 열어 주세요.`,
              sound: 'default',
              channelId: 'default',
            };
          })
        ),
      });
      if (!res.ok) throw new Error(`expo ${res.status}`);
      const result = (await res.json()) as {
        data?: { details?: { error?: string } }[];
      };
      // 앱을 지운 폰의 토큰은 정리한다
      const stale = chunk
        .filter(
          (_, j) => result.data?.[j]?.details?.error === 'DeviceNotRegistered'
        )
        .map((t) => t.token);
      if (stale.length) {
        await admin.from('push_tokens').delete().in('token', stale);
      }
    } catch (e) {
      console.error('[inactive-accounts] push', e);
      for (const t of chunk) failed.add(t.user_id);
    }
  }
  return [...failed];
}

/** 폴더 안의 파일을 모두 지운다 (하위 폴더 없음) */
async function removeFolder({ bucket, folder }: Folder) {
  for (;;) {
    const { data, error } = await admin.storage
      .from(bucket)
      .list(folder, { limit: 100 });
    if (error) throw error;
    const paths = data.filter((f) => f.id).map((f) => `${folder}/${f.name}`);
    if (paths.length === 0) return;
    const { error: removeError } = await admin.storage
      .from(bucket)
      .remove(paths);
    if (removeError) throw removeError;
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  let ok = true;

  const { data: idle, error } = await admin.rpc('claim_inactive_accounts');
  if (error) return json({ error: 'read_failed' }, 500);
  const accounts = (idle ?? []) as Idle[];
  if (accounts.length > 0) {
    const failed = await warn(accounts).catch((e) => {
      console.error('[inactive-accounts] tokens', e);
      return accounts.map((a) => a.user_id);
    });
    if (failed.length > 0) {
      ok = false;
      await admin.rpc('release_inactive_accounts', { targets: failed });
    }
  }

  const { data: folders, error: foldersError } = await admin.rpc(
    'expired_photo_folders'
  );
  if (foldersError) ok = false;
  for (const f of (folders ?? []) as Folder[]) {
    try {
      await removeFolder(f);
      await admin.rpc('photo_folder_removed', f);
    } catch (e) {
      ok = false;
      console.error('[inactive-accounts] photos', e);
    }
  }

  return json({ ok }, ok ? 200 : 500);
});
