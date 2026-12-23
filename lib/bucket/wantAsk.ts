/**
 * '하고 싶어요'를 누른 뒤: 날짜를 정해 볼지 묻는 토스트와, 모아서 보내는 알림.
 *
 * 알림은 토스트가 떠 있는 동안 보내지 않고 기다린다. 그 사이에 날을 고르면 고른 날까지 한 번에 알리고,
 * 여러 개를 이어 누르면 하나로 묶고, 다시 눌러 빼면 보내지 않는다.
 * 화면이 닫혀도 보내야 해서 컴포넌트가 아니라 여기서 기다린다.
 */
import { create } from 'zustand';

import { notifySpace } from '@/lib/push';

/** 토스트가 떠 있는 시간 = 알림을 기다리는 시간 */
export const ASK_MS = 5000;

export type WantAsk = {
  spaceId: string;
  itemId: string;
  title: string;
  /** 공간 사람이 모두 하고 싶다고 했는지 (토스트 문구) */
  everyone?: boolean;
};

type WantAskState = {
  /** '날짜를 정해 볼까요?' 토스트 */
  toast: WantAsk | null;
  /** 되는 날 고르는 창 */
  sheet: WantAsk | null;
};

export const useWantAskStore = create<WantAskState>(() => ({
  toast: null,
  sheet: null,
}));

/** 아직 안 보낸 알림: 항목 → 공간 */
const pending = new Map<string, string>();
/** 이번에 앱을 켜고 알린 항목 (껐다 켰다 해도 한 번만. 서버도 12시간에 한 번만 보낸다) */
const sent = new Set<string>();
let timer: ReturnType<typeof setTimeout> | undefined;

function send(itemIds: string[]) {
  const bySpace = new Map<string, string[]>();
  for (const id of itemIds) {
    const spaceId = pending.get(id);
    if (!spaceId) continue;
    pending.delete(id);
    sent.add(id);
    bySpace.set(spaceId, [...(bySpace.get(spaceId) ?? []), id]);
  }
  for (const [spaceId, ids] of bySpace) notifySpace(spaceId, 'wanted', ids);
}

/** 기다리던 알림을 보내고 토스트를 닫는다. 날을 고르는 중인 항목은 창이 닫힐 때 보낸다 */
function finish() {
  clearTimeout(timer);
  useWantAskStore.setState({ toast: null });
  const choosing = useWantAskStore.getState().sheet?.itemId;
  send([...pending.keys()].filter((id) => id !== choosing));
}

/** 누르자마자 토스트를 띄운다 (여러 개를 이어 누르면 마지막 것만 보인다) */
export function showWantToast(ask: WantAsk) {
  useWantAskStore.setState({ toast: ask });
}

/** 서버에 저장됐으면 알림을 줄 세운다. 이미 알린 항목이면 토스트만 잠깐 둔다 */
export function queueWant(spaceId: string, itemId: string) {
  if (!sent.has(itemId)) pending.set(itemId, spaceId);
  clearTimeout(timer);
  timer = setTimeout(finish, ASK_MS);
}

/** 다시 눌러 뺐거나 저장하지 못했으면 보내지 않는다 */
export function cancelWant(itemId: string) {
  pending.delete(itemId);
  if (useWantAskStore.getState().toast?.itemId === itemId) {
    useWantAskStore.setState({ toast: null });
  }
}

/** 이 항목의 '하고 싶어요' 알림이 아직 나가지 않았는지 (고른 날이 그 알림에 같이 실린다) */
export function isWantPending(itemId: string) {
  return pending.has(itemId);
}

/** 토스트의 닫기: 더 기다리지 않고 보낸다 */
export const closeWantToast = finish;

export function openDateSheet(ask: WantAsk) {
  useWantAskStore.setState({ toast: null, sheet: ask });
}

/** 날 고르는 창을 닫는다. 기다리던 알림이 있으면 이때 보낸다 (서버가 고른 날을 읽어 문구에 넣는다) */
export function closeDateSheet() {
  const itemId = useWantAskStore.getState().sheet?.itemId;
  useWantAskStore.setState({ sheet: null });
  if (itemId) send([itemId]);
}

/** 앱을 내리면 타이머가 멈출 수 있어서 기다리던 것을 모두 바로 보낸다 */
export function flushWants() {
  clearTimeout(timer);
  useWantAskStore.setState({ toast: null });
  send([...pending.keys()]);
}
