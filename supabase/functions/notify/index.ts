// 같은 공간 사람들에게 푸시 알림 보내기 (Expo 푸시 서비스).
// 앱이 항목을 담거나 기록을 남긴 뒤 부른다. 부른 사람(로그인 JWT)은 받지 않는다.
// 배포된 버전과 같은 코드다. 바꾸면 Supabase MCP deploy_edge_function 또는 supabase CLI로 다시 배포한다.
//
// 요청 본문
// - { spaceId, event: 'added', itemIds: string[] }  새로 담음 (여러 개면 한 번에)
// - { spaceId, event: 'done',  itemIds: [string] }  기록을 처음 남김 (별점은 부른 사람의 평가)
// - { spaceId, event: 'reviewed', itemIds: [string] }  다른 사람이 남긴 기록에 내 평가를 더함
// - { spaceId, event: 'commented', itemIds: [string] }  항목에 댓글을 남김 (부른 사람의 최근 댓글)
// - { spaceId, event: 'todo', itemIds: [string], todoIds: string[] }  할 것을 체크함
//   (지금도 체크돼 있는 것만 알린다. 알림함에는 예전 앱도 알아보게 kind 'done'으로 남긴다)
// - { spaceId, event: 'photos', itemIds: [string], photoCount: number }  이미 남긴 평가에 사진을 더 올림
//   (평가가 막 바뀌었을 때만. 알림함에는 예전 앱도 알아보게 kind 'reviewed'로 남긴다)
// - { spaceId, event: 'liked', itemIds: [string], photoPath: string }  사진에 하트를 누름
//   (그 사진을 올린 사람에게만, 하트를 막 눌렀을 때만. kind 'reviewed')
// - { spaceId, event: 'wanted', itemIds: string[] }  '하고 싶어요'를 누름 (이어 누른 것은 한 번에)
//   (막 눌렀을 때만, 같은 사람이 같은 항목으로 12시간 안에 또 보내지 않는다. kind 'added'.
//    하나면 부른 사람이 되는 날을 골라 뒀는지 보고 '○일 중 언제 할까요?'라고 묻는다. 날짜를 정한 항목이면 묻지 않는다)
// - { spaceId, event: 'dates', itemIds: [string], day? }  같이 갈 날을 고름
//   (막 골랐을 때만. 그 날 모두 되면 '다 되는 날' 알림(같은 날은 한 번), 아니면 같은 사람이 12시간에 한 번. kind 'added'.
//    날짜를 아직 안 정했으면 누를 때 다 되는 날은 그 날로 정할지 묻고, 아니면 되는 날 고르는 창을 연다)
// - { spaceId, event: 'goal', itemIds: [string] }  날짜를 정함 (목표 날짜)
//   (정한 날은 항목에서 읽는다. 지난 날이거나 이미 해냈으면 보내지 않는다. 알림함에는 kind 'added', detail 'dates')
// - { spaceId, event: 'assigned', itemIds: [string], todoIds: string[], userIds: string[] }  할 것을 맡김
//   (userIds 중 지금도 그 할 것을 맡고 있는 사람에게만. 알림함에는 kind 'added')
// - { spaceId, event: 'picked', saturday }  이번 주말에 하고 싶은 것을 고름 (항목은 보내지 않는다)
//   (막 골랐을 때만. 아직 안 고른 사람에게 '골랐어요' 한 번, 모두 골랐으면 모두에게 '겹친 게 있어요' 한 번.
//    무엇을 골랐는지는 적지 않는다. 알림함에는 kind 'added', 항목 없이)
//
// 같은 사람이 같은 항목으로 똑같은 알림을 10분 안에 다시 보내면 무시한다 (알림함의 actor_id로 구분).
//
// 알림함 detail: 'photos' | 'liked' | 'wanted' | 'dates' | 'picked' (새 앱만 보고 아이콘을 고른다. 예전 앱은 kind만 본다)
//
// 받는 사람이 설정에서 끈 종류(profiles.push_muted)는 푸시만 보내지 않는다 (알림함에는 남긴다).
//
// 막 바뀐 항목(최근 10분)만 알린다. 예전 항목으로 알림을 계속 보내는 걸 막으려고.
// 받는 사람마다 notifications(알림함)에도 한 줄씩 남긴다 (푸시를 꺼둔 사람도 앱에서 볼 수 있게).
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const MAX_ITEMS = 50;
const FRESH_MS = 10 * 60 * 1000;
/** '하고 싶어요'를 껐다 켰다 해도 알림이 계속 가지 않게 */
const WANTED_QUIET_MS = 12 * 60 * 60 * 1000;
/** 같은 '다 되는 날' 알림을 다시 보내지 않는 기간 */
const ALL_DAY_QUIET_MS = 30 * 24 * 60 * 60 * 1000;
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
/** 설정에서 켜고 끄는 알림 묶음 (앱 lib/pushPrefs.ts와 같게) */
const PUSH_GROUP: Record<string, string> = {
  added: 'added',
  done: 'record',
  reviewed: 'record',
  photos: 'record',
  todo: 'todo',
  assigned: 'todo',
  commented: 'comment',
  liked: 'like',
  wanted: 'plan',
  dates: 'plan',
  goal: 'plan',
  picked: 'plan',
};

const admin = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false, autoRefreshToken: false } }
);

type Body = {
  spaceId?: string;
  event?:
    | 'added'
    | 'done'
    | 'reviewed'
    | 'commented'
    | 'todo'
    | 'photos'
    | 'liked'
    | 'wanted'
    | 'dates'
    | 'goal'
    | 'assigned'
    | 'picked';
  itemIds?: string[];
  todoIds?: string[];
  /** event 'assigned': 새로 맡은 사람들 */
  userIds?: string[];
  /** event 'photos': 새로 올린 사진 수 */
  photoCount?: number;
  /** event 'liked': 하트를 누른 사진 경로 */
  photoPath?: string;
  /** event 'dates': 방금 고른 날 (YYYY-MM-DD) */
  day?: string;
  /** event 'picked': 그 주말의 토요일 (YYYY-MM-DD) */
  saturday?: string;
};

type Todo = {
  id?: string;
  text?: string;
  done?: boolean;
  assignees?: string[] | null;
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** 이 공간에서 보이는 이름 (그 공간에서 공개를 껐으면 '멤버') */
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
  if (!member?.show_profile) return '멤버';
  return member.nickname || profile?.nickname || '멤버';
}

/** 한국 날짜로 오늘 (YYYY-MM-DD) */
function koreanToday() {
  return new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** 'M월 D일 (요일)'. 날짜 모양이 아니면 null */
function dayText(day: unknown) {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const [y, m, d] = day.split('-').map(Number);
  return `${m}월 ${d}일 (${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]})`;
}

/** 물어볼 날들: '12월 26일 (토), 27일 (일)'. 넷부터는 '12월 26일 (토) 외 3일' */
function daysText(days: string[]) {
  if (days.length > 3) return `${dayText(days[0])} 외 ${days.length - 1}일`;
  return days
    .map((day, i) =>
      i > 0 && day.slice(0, 7) === days[i - 1].slice(0, 7)
        ? dayText(day)!.replace(/^\d+월 /, '')
        : dayText(day)
    )
    .join(', ');
}

/** 날짜를 정했다는 알림의 끝말. 되는 날을 고른 알림과 가려낼 때도 쓴다 */
const DECIDED = '정했어요 📅';

function quote(title: string) {
  const short = title.length > 20 ? `${title.slice(0, 20)}…` : title;
  return `'${short}'`;
}

type PushMessage = {
  to: string;
  title: string;
  body: string;
  sound: string;
  channelId: string;
  data: Record<string, unknown>;
};

/** Expo로 보내고, 보낸 수를 돌려준다 */
async function sendPush(messages: PushMessage[]) {
  // Expo는 한 번에 100개까지 받는다
  const stale: string[] = [];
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
      data?: { status: string; details?: { error?: string } }[];
    } | null;
    // 앱을 지운 폰의 토큰은 정리한다
    result?.data?.forEach((ticket, j) => {
      if (ticket.details?.error === 'DeviceNotRegistered') {
        stale.push(chunk[j].to);
      }
    });
  }
  if (stale.length) {
    await admin.from('push_tokens').delete().in('token', stale);
  }
  return messages.length - stale.length;
}

/** 모두 골랐을 때의 알림. 앞의 '골랐어요' 알림과 가려낼 때도 쓴다 */
const OVERLAP = '🎉 겹친 게 있어요! 이번 주말에 뭐 할지 열어 보세요';
const NO_OVERLAP = '이번엔 안 겹쳤어요. 다른 것 중에서 다시 골라 볼까요?';

/** 이번 주말 같이 고르기: 아직 안 고른 사람에게 '골랐어요', 모두 골랐으면 결과가 열렸다고 */
async function notifyPicked(
  spaceId: string,
  actor: string,
  memberIds: string[],
  saturday: unknown
) {
  if (typeof saturday !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(saturday)) {
    return json({ error: 'invalid_body' }, 400);
  }
  const [{ data: round }, { data: candidates }, { data: picks }] =
    await Promise.all([
      admin
        .from('weekend_rounds')
        .select('round, round_at, resting')
        .eq('space_id', spaceId)
        .eq('saturday', saturday)
        .maybeSingle(),
      admin
        .from('weekend_candidates')
        .select('item_id, round')
        .eq('space_id', spaceId)
        .eq('saturday', saturday),
      admin
        .from('weekend_picks')
        .select('item_id, user_id, created_at')
        .eq('space_id', spaceId)
        .eq('saturday', saturday),
    ]);
  if (!round || round.resting) return json({ sent: 0 });
  const now = new Set(
    (candidates ?? [])
      .filter((c) => c.round === round.round)
      .map((c) => c.item_id)
  );
  const current = (picks ?? []).filter(
    (p) => now.has(p.item_id) && memberIds.includes(p.user_id)
  );
  // 방금 고른 사람만 알릴 수 있다
  if (
    !current.some(
      (p) =>
        p.user_id === actor &&
        Date.now() - new Date(p.created_at).getTime() < FRESH_MS
    )
  ) {
    return json({ sent: 0 });
  }
  const pickers = new Set(current.map((p) => p.user_id));
  const all = memberIds.every((id) => pickers.has(id));
  const counts = new Map<string, number>();
  for (const p of current) {
    counts.set(p.item_id, (counts.get(p.item_id) ?? 0) + 1);
  }
  const overlap = [...counts.values()].some((n) => n >= 2);
  const others = memberIds.filter(
    (id) => id !== actor && (all || !pickers.has(id))
  );
  if (others.length === 0) return json({ sent: 0 });

  // 이번 차례에 이미 알렸으면 또 보내지 않는다 (고른 것을 바꿔 가며 계속 보내지 못하게)
  const { data: told } = await admin
    .from('notifications')
    .select('actor_id, body')
    .eq('space_id', spaceId)
    .eq('detail', 'picked')
    .gte('created_at', round.round_at)
    .limit(200);
  const isResult = (body: string) => body === OVERLAP || body === NO_OVERLAP;
  if (
    told?.some((n) =>
      all ? isResult(n.body) : n.actor_id === actor && !isResult(n.body)
    )
  ) {
    return json({ sent: 0 });
  }

  const [{ data: space }, name, { data: tokens }, { data: prefs }] =
    await Promise.all([
      admin.from('spaces').select('name, emoji').eq('id', spaceId).single(),
      displayName(spaceId, actor),
      admin.from('push_tokens').select('token, user_id').in('user_id', others),
      admin
        .from('profiles')
        .select('user_id, push_muted')
        .in('user_id', others),
    ]);
  const title = space ? `${space.emoji} ${space.name}` : 'DoIt2';
  const message = all
    ? overlap
      ? OVERLAP
      : NO_OVERLAP
    : `${name}님이 이번 주말에 하고 싶은 걸 골랐어요. 같이 골라 볼까요?`;

  const { error } = await admin.from('notifications').insert(
    others.map((userId) => ({
      user_id: userId,
      space_id: spaceId,
      item_id: null,
      // 예전 앱도 알아보는 종류로 남긴다
      kind: 'added',
      detail: 'picked',
      title,
      body: message,
      actor_id: actor,
    }))
  );
  if (error) console.error('inbox insert failed', error.message);

  const muted = new Set(
    (prefs ?? [])
      .filter((p) => (p.push_muted ?? []).includes(PUSH_GROUP.picked))
      .map((p) => p.user_id)
  );
  const messages = (tokens ?? [])
    .filter((t) => !muted.has(t.user_id))
    .map((t) => ({
      to: t.token,
      title,
      body: message,
      sound: 'default',
      channelId: 'default',
      // 누르면 고르는 화면으로 (예전 앱은 그 공간의 목록으로)
      data: { spaceId, itemId: null, kind: 'picked', screen: 'weekend' },
    }));
  if (!messages.length) return json({ sent: 0 });
  return json({ sent: await sendPush(messages) });
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const token = req.headers.get('Authorization')?.replace('Bearer ', '') ?? '';
  const { data: auth } = await admin.auth.getUser(token);
  const actor = auth.user?.id;
  if (!actor) return json({ error: 'unauthorized' }, 401);

  let body: Body;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'invalid_body' }, 400);
  }
  const { spaceId, event } = body;
  const itemIds = (body.itemIds ?? []).slice(0, MAX_ITEMS);
  if (
    !spaceId ||
    ![
      'added',
      'done',
      'reviewed',
      'commented',
      'todo',
      'photos',
      'liked',
      'wanted',
      'dates',
      'goal',
      'assigned',
      'picked',
    ].includes(event ?? '') ||
    (event !== 'picked' && !itemIds.length) ||
    (event === 'liked' && !body.photoPath)
  ) {
    return json({ error: 'invalid_body' }, 400);
  }

  // 부른 사람이 이 공간 멤버인지
  const { data: members } = await admin
    .from('space_members')
    .select('user_id')
    .eq('space_id', spaceId);
  if (!members?.some((m) => m.user_id === actor)) {
    return json({ error: 'not_member' }, 403);
  }
  let others = members.map((m) => m.user_id).filter((id) => id !== actor);
  if (others.length === 0) return json({ sent: 0 });
  if (event === 'picked') {
    return notifyPicked(
      spaceId,
      actor,
      members.map((m) => m.user_id),
      body.saturday
    );
  }

  // 하트: 그 사진을 올린 사람에게만, 방금 누른 하트일 때만
  if (event === 'liked') {
    const photoPath = body.photoPath!;
    const [{ data: owners }, { data: like }] = await Promise.all([
      admin
        .from('item_reviews')
        .select('user_id')
        .eq('item_id', itemIds[0])
        .contains('photos', [photoPath]),
      admin
        .from('photo_likes')
        .select('created_at')
        .eq('photo_path', photoPath)
        .eq('user_id', actor)
        .maybeSingle(),
    ]);
    const owner = owners?.[0]?.user_id;
    if (
      !owner ||
      !others.includes(owner) ||
      !like ||
      Date.now() - new Date(like.created_at).getTime() >= FRESH_MS
    ) {
      return json({ sent: 0 });
    }
    others = [owner];
  }

  // 맡김: 새로 맡은 사람에게만 (정말 맡고 있는지는 아래에서 할 것을 읽고 본다)
  if (event === 'assigned') {
    const to = new Set(body.userIds ?? []);
    others = others.filter((id) => to.has(id));
    if (others.length === 0) return json({ sent: 0 });
  }

  // 하고 싶어요: 방금 누른 것 중 얼마 전에 알리지 않은 것만 (지금 몇 명인지와 내가 되는 날도 같이)
  let wantCount = 0;
  let wantDays: string[] = [];
  const wantIds = new Set<string>();
  if (event === 'wanted') {
    const [{ data: wants }, { data: recent }, { data: votes }] =
      await Promise.all([
        admin
          .from('item_wants')
          .select('item_id, user_id, created_at')
          .in('item_id', itemIds),
        admin
          .from('notifications')
          .select('item_id')
          .eq('space_id', spaceId)
          .in('item_id', itemIds)
          .eq('detail', 'wanted')
          .eq('actor_id', actor)
          .gte(
            'created_at',
            new Date(Date.now() - WANTED_QUIET_MS).toISOString()
          ),
        admin
          .from('item_date_votes')
          .select('item_id, day')
          .in('item_id', itemIds)
          .eq('user_id', actor)
          .gte('day', koreanToday())
          .order('day'),
      ]);
    const told = new Set((recent ?? []).map((n) => n.item_id));
    for (const w of wants ?? []) {
      const at = new Date(w.created_at).getTime();
      if (
        w.user_id === actor &&
        Date.now() - at < FRESH_MS &&
        !told.has(w.item_id)
      ) {
        wantIds.add(w.item_id);
      }
    }
    if (wantIds.size === 0) return json({ sent: 0 });
    if (wantIds.size === 1) {
      const [only] = wantIds;
      wantCount = (wants ?? []).filter((w) => w.item_id === only).length;
      wantDays = (votes ?? [])
        .filter((v) => v.item_id === only)
        .map((v) => v.day);
    }
  }

  // 같이 갈 날: 방금 고른 것만. 고른 날에 공간 사람이 모두 되는지도 본다
  let allDay: string | null = null;
  if (event === 'dates') {
    const { data: votes } = await admin
      .from('item_date_votes')
      .select('user_id, day, created_at')
      .eq('item_id', itemIds[0]);
    const freshVote = votes?.some(
      (v) =>
        v.user_id === actor &&
        Date.now() - new Date(v.created_at).getTime() < FRESH_MS
    );
    if (!freshVote) return json({ sent: 0 });
    const today = koreanToday();
    const day = body.day;
    if (day && /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= today) {
      const memberIds = new Set(members.map((m) => m.user_id));
      const voters = new Set(
        (votes ?? [])
          .filter((v) => v.day === day && memberIds.has(v.user_id))
          .map((v) => v.user_id)
      );
      if (voters.size >= memberIds.size) allDay = day;
    }
  }

  // 이 공간 항목과, 부른 사람이 남긴 평가·최근 댓글
  const [{ data: items }, { data: reviews }, { data: comments }] =
    await Promise.all([
      admin
        .from('bucket_items')
        .select('id, title, updated_at, todos, goal, done')
        .eq('space_id', spaceId)
        .in('id', itemIds),
      admin
        .from('item_reviews')
        .select('item_id, rating, updated_at')
        .eq('user_id', actor)
        .in('item_id', itemIds),
      admin
        .from('item_comments')
        .select('item_id, body, created_at')
        .eq('user_id', actor)
        .in('item_id', itemIds)
        .order('created_at', { ascending: false })
        .limit(MAX_ITEMS),
    ]);
  const commentOf = new Map<string, { body: string; created_at: string }>();
  for (const c of comments ?? []) {
    if (!commentOf.has(c.item_id)) commentOf.set(c.item_id, c);
  }
  const reviewOf = new Map((reviews ?? []).map((r) => [r.item_id, r]));
  // 막 바뀐 것만 (평가 알림은 평가가 막 바뀌었는지로 본다)
  const isFresh = (at: string | undefined) =>
    !!at && Date.now() - new Date(at).getTime() < FRESH_MS;
  const fresh = (items ?? []).filter((it) =>
    event === 'wanted'
      ? wantIds.has(it.id)
      : event === 'liked' || event === 'dates'
        ? true
        : event === 'reviewed' || event === 'photos'
          ? isFresh(reviewOf.get(it.id)?.updated_at)
          : event === 'commented'
            ? isFresh(commentOf.get(it.id)?.created_at)
            : isFresh(it.updated_at)
  );
  if (fresh.length === 0) return json({ sent: 0 });

  const [{ data: space }, name, { data: allTokens }, { data: prefs }] =
    await Promise.all([
      admin.from('spaces').select('name, emoji').eq('id', spaceId).single(),
      displayName(spaceId, actor),
      admin.from('push_tokens').select('token, user_id').in('user_id', others),
      admin
        .from('profiles')
        .select('user_id, push_muted')
        .in('user_id', others),
    ]);
  const first = fresh[0];
  let message: string;
  /** 누르면 되는 날 고르는 창까지 연다 (새 앱만 본다) */
  let pickDates = false;
  /** 누르면 이 날로 정할지 바로 묻는다 (모두 되는 날. 새 앱만 본다) */
  let decideDay: string | null = null;
  const rating = reviewOf.get(first.id)?.rating ?? 0;
  const stars = rating > 0 ? ` ${'★'.repeat(rating)}` : '';
  if (event === 'done') {
    message = `${name}님이 ${quote(first.title)} 기록을 남겼어요${stars}`;
  } else if (event === 'reviewed') {
    message = `${name}님도 ${quote(first.title)}에 평가를 남겼어요${stars}`;
  } else if (event === 'todo') {
    // 보낸 할 것 중 지금도 체크돼 있는 것만
    const wanted = new Set((body.todoIds ?? []).slice(0, 30));
    const checked = ((first.todos as Todo[] | null) ?? []).filter(
      (t) => t.id && wanted.has(t.id) && t.done && t.text
    );
    if (checked.length === 0) return json({ sent: 0 });
    const what =
      checked.length === 1
        ? quote(checked[0].text!)
        : `${quote(checked[0].text!)} 외 ${checked.length - 1}개`;
    message = `${name}님이 ${quote(first.title)}에서 ${what}을(를) 했어요 ✓`;
  } else if (event === 'assigned') {
    const wanted = new Set((body.todoIds ?? []).slice(0, 30));
    const given = ((first.todos as Todo[] | null) ?? []).filter(
      (t) => t.id && wanted.has(t.id) && !t.done && t.text
    );
    // 그 사이 뺐으면 보내지 않는다. 앱이 같은 것을 맡은 사람끼리 묶어서 보낸다
    others = others.filter((id) =>
      given.some((t) => t.assignees?.includes(id))
    );
    const mine = given.filter((t) =>
      others.every((id) => t.assignees?.includes(id))
    );
    if (others.length === 0 || mine.length === 0) return json({ sent: 0 });
    const what =
      mine.length === 1
        ? quote(mine[0].text!)
        : `${quote(mine[0].text!)} 외 ${mine.length - 1}개`;
    message = `${name}님이 ${quote(first.title)}에서 ${what}을(를) 맡겼어요 🙋`;
  } else if (event === 'photos') {
    const count = Math.min(Math.max(Math.round(body.photoCount ?? 1), 1), 5);
    message = `${name}님이 ${quote(first.title)}에 사진 ${count}장을 올렸어요 📷`;
  } else if (event === 'liked') {
    message = `${name}님이 ${quote(first.title)}에 올린 사진에 하트를 눌렀어요 ❤️`;
  } else if (event === 'wanted') {
    const goal = first.goal as { date?: string; until?: string | null } | null;
    const decided = (goal?.until ?? goal?.date ?? '') >= koreanToday();
    pickDates = fresh.length === 1 && !decided && !first.done;
    if (fresh.length > 1) {
      message = `${name}님이 ${quote(first.title)} 외 ${fresh.length - 1}개를 하고 싶대요! 언제 할지 같이 정해요`;
    } else {
      message = `${name}님${wantCount >= 2 ? '도' : '이'} ${quote(first.title)} 하고 싶대요!`;
      if (pickDates) {
        message +=
          wantDays.length > 1
            ? ` ${daysText(wantDays)} 중 언제 할까요?`
            : wantDays.length === 1
              ? ` ${dayText(wantDays[0])} 어때요?`
              : ' 언제 할지 같이 정해요';
      }
    }
  } else if (event === 'dates') {
    const goal = first.goal as { date?: string; until?: string | null } | null;
    const decided = (goal?.until ?? goal?.date ?? '') >= koreanToday();
    if (!decided && !first.done) {
      if (allDay) decideDay = allDay;
      else pickDates = true;
    }
    if (allDay) {
      message = `🎉 모두 되는 날이 생겼어요: ${quote(first.title)} ${dayText(allDay)}`;
    } else {
      message = `${name}님이 ${quote(first.title)} 같이 갈 수 있는 날을 골랐어요 📅`;
    }
  } else if (event === 'goal') {
    const goal = first.goal as { date?: string; until?: string | null } | null;
    const from = dayText(goal?.date);
    const until = dayText(goal?.until);
    const last = until ? goal!.until! : goal?.date;
    if (!from || first.done || last! < koreanToday()) return json({ sent: 0 });
    const when =
      until && goal!.until !== goal!.date ? `${from}~${until}` : from;
    // 하루에 묶은 것: 같은 날로 함께 정한 것만 센다
    const together = fresh.filter(
      (it) =>
        !it.done && (it.goal as { date?: string } | null)?.date === goal!.date
    ).length;
    const what =
      together > 1
        ? `${quote(first.title)} 외 ${together - 1}개`
        : quote(first.title);
    message = `${name}님이 ${what} 날짜를 ${when}로 ${DECIDED}`;
  } else if (event === 'commented') {
    const body = commentOf.get(first.id)?.body ?? '';
    const short = body.length > 30 ? `${body.slice(0, 30)}…` : body;
    message = `${name}님이 ${quote(first.title)}에 댓글을 남겼어요: “${short}”`;
  } else {
    message =
      fresh.length === 1
        ? `${name}님이 ${quote(first.title)}을(를) 담았어요`
        : `${name}님이 ${quote(first.title)} 외 ${fresh.length - 1}개를 담았어요`;
  }

  const title = space ? `${space.emoji} ${space.name}` : 'DoIt2';
  const itemId = fresh.length === 1 ? first.id : null;

  // 하고 싶어요 여러 개: 항목 없이 남아서 위에서 못 거른다. 같은 문구면 또 보내지 않는다
  if (event === 'wanted' && !itemId) {
    const since = new Date(Date.now() - WANTED_QUIET_MS).toISOString();
    const { data: recent } = await admin
      .from('notifications')
      .select('id')
      .eq('space_id', spaceId)
      .is('item_id', null)
      .eq('body', message)
      .eq('actor_id', actor)
      .gte('created_at', since)
      .limit(1);
    if (recent?.length) return json({ sent: 0 });
  }

  // 같이 갈 날: '다 되는 날'은 같은 날로 한 번만, 고른 알림은 같은 사람이 12시간에 한 번만
  if (event === 'dates') {
    const quiet = allDay ? ALL_DAY_QUIET_MS : WANTED_QUIET_MS;
    const since = new Date(Date.now() - quiet).toISOString();
    const { data: recent } = await admin
      .from('notifications')
      .select('id, body, actor_id')
      .eq('space_id', spaceId)
      .eq('item_id', first.id)
      .eq('detail', 'dates')
      .gte('created_at', since)
      .limit(100);
    const repeated = allDay
      ? recent?.some((n) => n.body === message)
      : // 날짜를 정한 알림(goal)도 detail이 'dates'라 빼고 센다
        recent?.some((n) => n.actor_id === actor && !n.body.endsWith(DECIDED));
    if (repeated) return json({ sent: 0 });
  }

  // 날짜 정함: 마지막으로 알린 날짜와 같으면 또 보내지 않는다 (다른 날로 바꿨다가 되돌린 것은 알린다)
  if (event === 'goal') {
    const told = admin
      .from('notifications')
      .select('body')
      .eq('space_id', spaceId);
    // 여러 개를 한 번에 정한 알림은 항목 없이 남는다
    const { data: recent } = await (
      itemId ? told.eq('item_id', itemId) : told.is('item_id', null)
    )
      .eq('detail', 'dates')
      .like('body', `%${DECIDED}`)
      .gte('created_at', new Date(Date.now() - WANTED_QUIET_MS).toISOString())
      .order('created_at', { ascending: false })
      .limit(1);
    if (recent?.[0]?.body === message) return json({ sent: 0 });
  }

  // 그 밖의 알림: 같은 사람이 같은 항목으로 똑같은 알림을 방금 보냈으면 또 보내지 않는다
  // (같은 요청을 되풀이해서 다른 멤버에게 푸시를 계속 보내는 것을 막는다. 새 댓글처럼 문구가 다르면 보낸다)
  if (event !== 'wanted' && event !== 'dates' && event !== 'goal') {
    const since = new Date(Date.now() - FRESH_MS).toISOString();
    const same = admin
      .from('notifications')
      .select('user_id')
      .eq('space_id', spaceId)
      .eq('actor_id', actor)
      .eq('body', message)
      .gte('created_at', since);
    // 여러 개를 한 번에 담은 알림은 항목 없이 남는다
    const { data: recent } = await (
      itemId ? same.eq('item_id', itemId) : same.is('item_id', null)
    ).limit(100);
    if (event === 'assigned') {
      // 사람마다 다르게 보내서, 이미 받은 사람만 뺀다
      const told = new Set((recent ?? []).map((n) => n.user_id));
      others = others.filter((id) => !told.has(id));
      if (others.length === 0) return json({ sent: 0 });
    } else if (recent?.length) {
      return json({ sent: 0 });
    }
  }

  // 알림함 (실패해도 푸시는 보낸다)
  await admin
    .from('notifications')
    .insert(
      others.map((userId) => ({
        user_id: userId,
        space_id: spaceId,
        item_id: itemId,
        // 예전 앱은 'todo'·'photos'·'liked'·'wanted'·'dates'·'goal'을 몰라서 아는 종류로 남긴다
        kind:
          event === 'todo'
            ? 'done'
            : event === 'photos' || event === 'liked'
              ? 'reviewed'
              : event === 'wanted' ||
                  event === 'dates' ||
                  event === 'goal' ||
                  event === 'assigned'
                ? 'added'
                : event,
        detail:
          event === 'photos' ||
          event === 'liked' ||
          event === 'wanted' ||
          event === 'dates'
            ? event
            : event === 'goal'
              ? 'dates'
              : null,
        title,
        body: message,
        // 누가 한 일인지 (같은 알림을 또 보내지 않을 때 쓴다)
        actor_id: actor,
      }))
    )
    .then(({ error }) => {
      if (error) console.error('inbox insert failed', error.message);
    });

  // 이 종류를 꺼 둔 사람에게는 푸시를 보내지 않는다
  const group = PUSH_GROUP[event!];
  const muted = new Set(
    (prefs ?? [])
      .filter((p) => (p.push_muted ?? []).includes(group))
      .map((p) => p.user_id)
  );
  const to = new Set(others);
  const tokens = (allTokens ?? []).filter(
    (t) => to.has(t.user_id) && !muted.has(t.user_id)
  );
  if (!tokens.length) return json({ sent: 0 });

  const messages = tokens.map((t) => ({
    to: t.token,
    title,
    body: message,
    sound: 'default',
    channelId: 'default',
    // 누르면 이 공간의 그 항목으로
    data: decideDay
      ? { spaceId, itemId, decideDay }
      : pickDates
        ? { spaceId, itemId, pickDates }
        : { spaceId, itemId },
  }));

  return json({ sent: await sendPush(messages) });
});
