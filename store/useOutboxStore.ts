/**
 * 아직 서버에 올리지 못한 변경 대기열 (오프라인일 때 바꾼 내용을 지킨다).
 * 공간 항목을 바꾸면 먼저 여기에 넣고 바로 올려본다. 올라가면 빠지고, 실패하면 남아서
 * 다시 연결될 때 올린다. 앱을 꺼도 남도록 휴대폰에 저장한다.
 *
 * 항목은 내용 대신 id만 적는다. 올릴 때 그 순간의 최신 내용을 읽어서 올린다.
 * review: 그 항목의 '내 평가'를 서버와 맞춘다 (폰에 내 평가가 있으면 저장, 없으면 지우기).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { TodoOp } from '@/lib/bucket/types';

export type OutboxOp = 'upsert' | 'delete' | 'review' | 'todo';

export type OutboxEntry = {
  spaceId: string;
  itemId: string;
  op: OutboxOp;
  /** 올라가면 같은 공간 사람들에게 보낼 알림 */
  notify?: 'added' | 'done' | 'reviewed' | 'goal';
  /** review: 새로 고른 내 사진 수 (평가 알림을 안 보낼 때 '사진 n장을 올렸어요'로 알린다) */
  newPhotos?: number;
  /** 올리는 사이에 또 바뀌었는지 알아보는 번호 */
  rev: number;
  /** upsert: 할 것 목록도 통째로 올릴지 (새 항목이거나 수정 화면에서 바꿨을 때만) */
  withTodos?: boolean;
  /**
   * upsert: 바뀐 칸들 (title, memo, done ...). 올릴 때 이 칸만 고쳐서, 그 사이 다른 사람이 바꾼
   * 다른 칸(예: 상대가 남긴 기록)을 예전 값으로 덮어쓰지 않는다.
   * 없으면 항목을 통째로 올린다 (새로 담은 항목, 예전 앱이 적어 둔 변경).
   */
  fields?: string[];
  /** todo: 아직 안 올라간 할 것 변경들 (차례대로) */
  todoOps?: TodoOp[];
};

type OutboxState = {
  /** `${spaceId}:${itemId}` → 대기 중인 변경 */
  entries: Record<string, OutboxEntry>;
  /** 서버에서 지워야 할 사진 경로 */
  photoPaths: string[];

  /** fields: 바뀐 칸들. 안 주면 통째로 올린다 (새 항목) */
  queueUpsert: (
    spaceId: string,
    itemIds: string[],
    notify?: 'added' | 'done' | 'goal',
    withTodos?: boolean,
    fields?: string[]
  ) => void;
  /** 할 것 체크·추가를 적어둔다 */
  queueTodoOps: (spaceId: string, itemId: string, ops: TodoOp[]) => void;
  queueDelete: (spaceId: string, itemIds: string[]) => void;
  /** 내 평가를 서버와 맞추라고 적어둔다 */
  queueReview: (
    spaceId: string,
    itemId: string,
    notify?: 'done' | 'reviewed',
    newPhotos?: number
  ) => void;
  queuePhotoRemoval: (paths: (string | null | undefined)[]) => void;
  /** 올라간 변경을 뺀다. 그 사이에 또 바뀌었으면(rev가 다르면) 남긴다 */
  settle: (entries: OutboxEntry[]) => void;
  settlePhotos: (paths: string[]) => void;
  /** 더 이상 들어가 있지 않은 공간의 변경은 버린다 */
  dropSpace: (spaceId: string) => void;
  clear: () => void;
};

let nextRev = 1;
/** 항목 변경·내 평가·할 것 변경은 따로 센다 (같은 항목이어도 모두 올려야 한다) */
const keyOf = (spaceId: string, itemId: string, op: OutboxOp) =>
  op === 'review' || op === 'todo'
    ? `${spaceId}:${itemId}:${op}`
    : `${spaceId}:${itemId}`;

export const useOutboxStore = create<OutboxState>()(
  persist(
    (set, get) => ({
      entries: {},
      photoPaths: [],

      queueUpsert: (spaceId, itemIds, notify, withTodos, fields) => {
        if (itemIds.length === 0) return;
        const entries = { ...get().entries };
        for (const itemId of itemIds) {
          const key = keyOf(spaceId, itemId, 'upsert');
          const prev = entries[key];
          entries[key] = {
            spaceId,
            itemId,
            op: 'upsert',
            // 처음 담은 알림('added')이 아직 안 나갔으면 그대로 둔다
            // 날짜 정함(goal)보다 해냄(done) 알림이 먼저다. 그 밖에는 먼저 쌓인 것을 지킨다
            notify:
              prev?.notify === 'goal'
                ? (notify ?? prev.notify)
                : (prev?.notify ?? notify),
            // 앞서 할 것까지 올리기로 했으면 그대로 둔다
            withTodos: Boolean(prev?.withTodos || withTodos),
            // 통째로 올리기로 한 변경(새 항목)이 아직 안 올라갔으면 계속 통째로, 아니면 바뀐 칸을 모은다
            fields:
              prev?.op === 'upsert'
                ? prev.fields && fields
                  ? [...new Set([...prev.fields, ...fields])]
                  : undefined
                : fields,
            rev: nextRev++,
          };
        }
        set({ entries });
      },

      queueTodoOps: (spaceId, itemId, ops) => {
        if (ops.length === 0) return;
        const key = keyOf(spaceId, itemId, 'todo');
        const prev = get().entries[key];
        set({
          entries: {
            ...get().entries,
            [key]: {
              spaceId,
              itemId,
              op: 'todo',
              todoOps: [...(prev?.todoOps ?? []), ...ops],
              rev: nextRev++,
            },
          },
        });
      },

      queueDelete: (spaceId, itemIds) => {
        if (itemIds.length === 0) return;
        const entries = { ...get().entries };
        for (const itemId of itemIds) {
          entries[keyOf(spaceId, itemId, 'delete')] = {
            spaceId,
            itemId,
            op: 'delete',
            rev: nextRev++,
          };
          // 항목이 지워지면 평가·할 것 변경도 같이 지워진다
          delete entries[keyOf(spaceId, itemId, 'review')];
          delete entries[keyOf(spaceId, itemId, 'todo')];
        }
        set({ entries });
      },

      queueReview: (spaceId, itemId, notify, newPhotos = 0) => {
        const key = keyOf(spaceId, itemId, 'review');
        const prev = get().entries[key];
        set({
          entries: {
            ...get().entries,
            [key]: {
              spaceId,
              itemId,
              op: 'review',
              notify: prev?.notify ?? notify,
              newPhotos: (prev?.newPhotos ?? 0) + newPhotos,
              rev: nextRev++,
            },
          },
        });
      },

      queuePhotoRemoval: (paths) => {
        const add = paths.filter((p): p is string => Boolean(p));
        if (add.length === 0) return;
        set({ photoPaths: [...new Set([...get().photoPaths, ...add])] });
      },

      settle: (done) => {
        const entries = { ...get().entries };
        for (const e of done) {
          const key = keyOf(e.spaceId, e.itemId, e.op);
          if (entries[key]?.rev === e.rev) delete entries[key];
        }
        set({ entries });
      },

      settlePhotos: (paths) => {
        const gone = new Set(paths);
        set({ photoPaths: get().photoPaths.filter((p) => !gone.has(p)) });
      },

      dropSpace: (spaceId) => {
        const entries = Object.fromEntries(
          Object.entries(get().entries).filter(([, e]) => e.spaceId !== spaceId)
        );
        set({ entries });
      },

      clear: () => set({ entries: {}, photoPaths: [] }),
    }),
    {
      name: 'doit2-outbox',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ entries: s.entries, photoPaths: s.photoPaths }),
      onRehydrateStorage: () => (state) => {
        // 다시 켰을 때 번호가 겹치지 않게 이어서 센다
        const max = Math.max(
          0,
          ...Object.values(state?.entries ?? {}).map((e) => e.rev)
        );
        nextRev = max + 1;
      },
    }
  )
);

/** 이 공간에서 아직 안 올라간 항목 id들 */
export function pendingFor(spaceId: string) {
  const upserts = new Set<string>();
  /** 바뀐 칸만 올릴 항목의 그 칸들 (여기 없는 upsert는 통째로 올린다) */
  const upsertFields = new Map<string, string[]>();
  const deletes = new Set<string>();
  /** 내 평가가 아직 안 올라간 항목 */
  const reviews = new Set<string>();
  /** 아직 안 올라간 할 것 변경 (서버에서 받은 목록 위에 다시 얹는다) */
  const todoOps = new Map<string, TodoOp[]>();
  for (const e of Object.values(useOutboxStore.getState().entries)) {
    if (e.spaceId !== spaceId) continue;
    if (e.op === 'upsert') {
      upserts.add(e.itemId);
      if (e.fields) {
        upsertFields.set(
          e.itemId,
          e.withTodos ? [...e.fields, 'todos'] : e.fields
        );
      }
    } else if (e.op === 'delete') deletes.add(e.itemId);
    else if (e.op === 'todo') todoOps.set(e.itemId, e.todoOps ?? []);
    else reviews.add(e.itemId);
  }
  return { upserts, upsertFields, deletes, reviews, todoOps };
}

/** 아직 안 올라간 변경 개수 (안내 띠에 보여준다) */
export function usePendingCount() {
  return useOutboxStore((s) => Object.keys(s.entries).length);
}
