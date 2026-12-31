import type { RealtimeChannel } from '@supabase/supabase-js';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';

import { pickCandidates, type WeekendState } from '@/lib/bucket/weekend';
import { isNetworkError, noteFailure } from '@/lib/connection';
import { notifyWeekendPicked } from '@/lib/push';
import { openChannel } from '@/lib/supabase/channel';
import { supabase } from '@/lib/supabase/client';
import type { Database } from '@/lib/supabase/database.types';
import { useBucketStore } from '@/store/useBucketStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useSpaceStore } from '@/store/useSpaceStore';

export type WeekendEntry = {
  /** off: 서버에 아직 없는 기능이거나 이 공간에서 쓸 수 없다. error: 인터넷 문제 */
  status: 'loading' | 'ready' | 'off' | 'error';
  /** 아직 아무도 열지 않았으면 null */
  state: WeekendState | null;
};

const LOADING: WeekendEntry = { status: 'loading', state: null };

/** 공간·주말마다의 상태. 폰에 저장하지 않는다 */
const useWeekendStore = create<{ entries: Record<string, WeekendEntry> }>(
  () => ({ entries: {} })
);
const keyOf = (spaceId: string, saturday: string) => `${spaceId}:${saturday}`;
const setEntry = (key: string, entry: WeekendEntry) =>
  useWeekendStore.setState((s) => ({
    entries: { ...s.entries, [key]: entry },
  }));

type Functions = Database['public']['Functions'];
type WeekendCall =
  | 'weekend_state'
  | 'open_weekend'
  | 'add_weekend_items'
  | 'pick_weekend'
  | 'rest_weekend';

/** 늦게 온 옛 답이 새 답을 덮지 않게 부른 차례를 센다 */
let calls = 0;
const applied = new Map<string, number>();

/** 서버 함수를 부르고 돌려준 상태로 바꾼다. 되면 그 상태, 안 되면 undefined */
async function call<T extends WeekendCall>(
  name: T,
  args: Functions[T]['Args']
): Promise<WeekendState | null | undefined> {
  const key = keyOf(args.p_space, args.p_saturday);
  const order = ++calls;
  const { data, error } = await supabase.rpc(name, args as never);
  if (error) {
    noteFailure(error);
    const before = useWeekendStore.getState().entries[key];
    // 보고 있던 것이 있으면 그대로 둔다 (다시 받을 때 바뀐다)
    if (before?.status !== 'ready') {
      setEntry(key, {
        status: isNetworkError(error) ? 'error' : 'off',
        state: null,
      });
    }
    return undefined;
  }
  const state = data as unknown as WeekendState | null;
  if (order > (applied.get(key) ?? 0)) {
    applied.set(key, order);
    setEntry(key, { status: 'ready', state });
  }
  return state;
}

/** 공간마다 실시간 연결 하나. 마지막 화면이 닫히면 끊는다 */
const channels = new Map<string, { channel: RealtimeChannel; users: number }>();

function watch(spaceId: string, saturday: string) {
  const key = keyOf(spaceId, saturday);
  const open = channels.get(key);
  if (open) {
    open.users += 1;
    return;
  }
  const channel = openChannel(`weekend:${key}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'weekend_rounds',
        filter: `space_id=eq.${spaceId}`,
      },
      // 누가 무엇을 골랐는지는 여기 안 온다. 바뀌었다는 것만 보고 다시 받는다
      () =>
        void call('weekend_state', { p_space: spaceId, p_saturday: saturday })
    )
    .subscribe();
  channels.set(key, { channel, users: 1 });
}

function unwatch(spaceId: string, saturday: string) {
  const key = keyOf(spaceId, saturday);
  const open = channels.get(key);
  if (!open) return;
  open.users -= 1;
  if (open.users > 0) return;
  channels.delete(key);
  void supabase.removeChannel(open.channel);
}

/** 하고 싶다고 한 사람 수. 못 받으면 없는 것으로 본다 (순서만 조금 달라진다) */
async function wantCounts(spaceId: string) {
  const { data } = await supabase
    .from('item_wants')
    .select('item_id')
    .eq('space_id', spaceId);
  const counts = new Map<string, number>();
  for (const w of data ?? []) {
    counts.set(w.item_id, (counts.get(w.item_id) ?? 0) + 1);
  }
  return (itemId: string) => counts.get(itemId) ?? 0;
}

/**
 * 이번 주말 같이 고르기 (함께 쓰는 공간). spaceId가 null이면 아무것도 하지 않는다.
 * 다른 사람이 고르거나 후보를 더하면 바로 바뀐다
 */
export function useWeekend(spaceId: string | null, saturday: string) {
  const entry = useWeekendStore((s) =>
    spaceId ? (s.entries[keyOf(spaceId, saturday)] ?? LOADING) : LOADING
  );
  const signedIn = useSpaceStore((s) => s.status === 'ready');

  useEffect(() => {
    if (!spaceId || !signedIn) return;
    const load = () =>
      void call('weekend_state', { p_space: spaceId, p_saturday: saturday });
    load();
    watch(spaceId, saturday);
    // 뒤에 가 있는 동안 바뀐 것은 실시간으로 오지 않는다
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') load();
    });
    return () => {
      sub.remove();
      unwatch(spaceId, saturday);
    };
  }, [spaceId, saturday, signedIn]);

  const reload = () =>
    spaceId
      ? call('weekend_state', { p_space: spaceId, p_saturday: saturday })
      : Promise.resolve(undefined);

  /** 처음 열거나(1), 안 겹쳐서 다시 고른다(지금 차례 + 1). 남이 먼저 열었으면 그 후보가 온다 */
  const start = async (round: number) => {
    if (!spaceId) return undefined;
    const wants = await wantCounts(spaceId);
    const { items, spaceId: now } = useBucketStore.getState();
    if (now !== spaceId) return undefined;
    const seen = entry.state?.candidates.map((c) => c.itemId) ?? [];
    let next = pickCandidates(items, { saturday, wants, exclude: seen });
    // 새로 보여 줄 것이 모자라면 앞에서 나온 것도 다시 낸다
    if (round > 1 && next.length < 2) {
      next = pickCandidates(items, { saturday, wants });
    }
    return call('open_weekend', {
      p_space: spaceId,
      p_saturday: saturday,
      p_round: round,
      p_items: next.map((it) => it.id),
    });
  };

  /** 후보 더하기. ids를 주면 내가 넣는 것, 없으면 '다른 것 보기' */
  const add = async (ids?: string[]) => {
    if (!spaceId) return undefined;
    const items =
      ids ??
      pickCandidates(useBucketStore.getState().items, {
        saturday,
        wants: await wantCounts(spaceId),
        exclude: entry.state?.candidates.map((c) => c.itemId),
      }).map((it) => it.id);
    if (items.length === 0) return undefined;
    return call('add_weekend_items', {
      p_space: spaceId,
      p_saturday: saturday,
      p_items: items,
      p_own: !!ids,
    });
  };

  /** 내가 고른 것을 저장한다. 이번 차례에 처음 고른 것이면 알린다 */
  const pick = async (ids: string[]) => {
    const { state } = entry;
    const me = useSpaceStore.getState().userId;
    if (!spaceId || !state || !me) return undefined;
    const first = !state.pickers.includes(me);
    const next = await call('pick_weekend', {
      p_space: spaceId,
      p_saturday: saturday,
      p_round: state.round,
      p_items: ids,
    });
    if (next?.pickers.includes(me)) {
      useSettingsStore.getState().answerWeekend(spaceId, saturday);
      if (first) notifyWeekendPicked(spaceId, saturday);
    }
    return next;
  };

  const rest = async (on: boolean) => {
    if (!spaceId) return undefined;
    const next = await call('rest_weekend', {
      p_space: spaceId,
      p_saturday: saturday,
      p_rest: on,
    });
    if (next && on) {
      useSettingsStore.getState().answerWeekend(spaceId, saturday);
    }
    return next;
  };

  return { ...entry, reload, start, add, pick, rest };
}
