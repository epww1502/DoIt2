// 도착한 편지 알리기: 열린 기념일 편지를 찾아 같은 공간 사람들에게 푸시와 알림함으로 알린다.
// 데이터베이스의 예약 작업(pg_cron)이 10분마다 부른다. 편지에 붙지 않은 사진도 같이 치운다.
// 배포된 버전과 같은 코드다. 바꾸면 Supabase MCP deploy_edge_function 또는 supabase CLI로 다시 배포한다.
//
// 요청에서 아무것도 받지 않고, 이미 열린 편지를 한 번씩만 알리므로 누가 불러도 정해진 일을 할 뿐이다
// (그래서 로그인 없이 부를 수 있게 배포한다: verify_jwt false).
// 편지 내용은 읽지도 보내지도 않는다.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

const admin = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false, autoRefreshToken: false } }
);

type Letter = { id: string; space_id: string; author: string; label: string };

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** 이 공간에서 보이는 이름 (notify 함수와 같게. 공개를 껐으면 null) */
async function displayName(spaceId: string, userId: string) {
  const [{ data: member }, { data: profile }] = await Promise.all([
    admin
      .from('space_members')
      .select('nickname, show_profile')
      .eq('space_id', spaceId)
      .eq('user_id', userId)
      .maybeSingle(),
    admin
      .from('profiles')
      .select('nickname')
      .eq('user_id', userId)
      .maybeSingle(),
  ]);
  if (!member?.show_profile) return null;
  return member.nickname || profile?.nickname || null;
}

async function announce(letter: Letter) {
  const { data: members, error } = await admin
    .from('space_members')
    .select('user_id')
    .eq('space_id', letter.space_id);
  if (error) throw error;
  // 쓴 사람을 차단한 사람에게는 알리지 않는다 (편지도 보이지 않는다)
  const { data: blocks, error: blocksError } = await admin
    .from('user_blocks')
    .select('blocker_id')
    .eq('blocked_id', letter.author);
  if (blocksError) throw blocksError;
  const blockers = new Set(blocks.map((b) => b.blocker_id));
  const others = members
    .map((m) => m.user_id)
    .filter((id) => id !== letter.author && !blockers.has(id));
  if (others.length === 0) return;

  const [{ data: space }, name, { data: tokens }] = await Promise.all([
    admin
      .from('spaces')
      .select('name, emoji')
      .eq('id', letter.space_id)
      .single(),
    displayName(letter.space_id, letter.author),
    admin.from('push_tokens').select('token, user_id').in('user_id', others),
  ]);
  const title = space ? `${space.emoji} ${space.name}` : 'DoIt2';
  const body = name
    ? `${name}님이 보낸 ${letter.label} 편지가 도착했어요 💌`
    : `${letter.label} 편지가 도착했어요 💌`;

  const { error: inboxError } = await admin.from('notifications').insert(
    others.map((userId) => ({
      user_id: userId,
      space_id: letter.space_id,
      letter_id: letter.id,
      // 예전 앱은 'letter'를 몰라서 kind는 아는 종류로 남긴다
      kind: 'added',
      detail: 'letter',
      title,
      body,
      actor_id: letter.author,
    }))
  );
  if (inboxError) throw inboxError;

  const messages = (tokens ?? []).map((t) => ({
    to: t.token,
    title,
    body,
    sound: 'default',
    channelId: 'default',
    data: { spaceId: letter.space_id, letterId: letter.id },
  }));
  // Expo는 한 번에 100개까지 받는다
  for (let i = 0; i < messages.length; i += 100) {
    const chunk = messages.slice(i, i + 100);
    const res = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(chunk),
    });
    const result = (await res.json().catch(() => null)) as {
      data?: { details?: { error?: string } }[];
    } | null;
    // 앱을 지운 폰의 토큰은 정리한다
    const stale = chunk
      .filter(
        (_, j) => result?.data?.[j]?.details?.error === 'DeviceNotRegistered'
      )
      .map((m) => m.to);
    if (stale.length) {
      await admin.from('push_tokens').delete().in('token', stale);
    }
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const { data: letters, error } = await admin.rpc('claim_opened_letters');
  if (error) return json({ error: 'read_failed' }, 500);

  let failed = 0;
  for (const letter of (letters ?? []) as Letter[]) {
    try {
      await announce(letter);
    } catch (e) {
      failed += 1;
      console.error('[letters]', letter.id, e);
    }
  }

  const { data: loose } = await admin.rpc('loose_letter_photos');
  if (loose?.length) {
    const { error: photoError } = await admin.storage
      .from('photos')
      .remove(loose as string[]);
    if (photoError) console.error('[letters] photos', photoError.message);
  }

  return json({ ok: failed === 0 }, failed === 0 ? 200 : 500);
});
