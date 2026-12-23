/**
 * 기념일. 공간의 것은 서버에 두고 폰에도 받아 두며, '나만 보기'의 것은 이 폰에만 둔다.
 * 알림은 폰마다 예약하므로 들어가 있는 모든 공간의 것을 한 번에 받는다.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { parseRules } from '@/lib/anniversary/dates';
import {
  ANNIVERSARY_KINDS,
  REMIND_ORDER,
  type Anniversary,
  type AnniversaryInput,
  type AnniversaryKind,
} from '@/lib/anniversary/types';
import { noteFailure } from '@/lib/connection';
import { supabase } from '@/lib/supabase/client';
import type { AnniversaryRow } from '@/lib/supabase/database.types';
import { randomUUID } from '@/lib/uuid';
import { LOCAL_KEY } from '@/store/useBucketStore';

type BySpace = Record<string, Anniversary[]>;

type AnniversaryState = {
  /** 공간 id → 기념일들. '나만 보기'는 LOCAL_KEY */
  bySpace: BySpace;
  load: () => Promise<void>;
  /** 새로 담거나(id 없이) 고친다. 서버에 저장하지 못하면 되돌리고 오류를 던진다 */
  save: (
    spaceId: string | null,
    input: AnniversaryInput,
    id?: string
  ) => Promise<void>;
  remove: (spaceId: string | null, id: string) => Promise<void>;
  applyRow: (row: AnniversaryRow) => void;
  applyDelete: (id: string) => void;
  clear: () => void;
};

export const anniversaryKey = (spaceId: string | null) => spaceId ?? LOCAL_KEY;

function fromRow(row: AnniversaryRow): Anniversary {
  const remind: unknown[] = Array.isArray(row.remind) ? row.remind : [];
  return {
    id: row.id,
    // 더 새 버전이 만든 모르는 종류여도 보이게
    kind: (ANNIVERSARY_KINDS as readonly string[]).includes(row.kind)
      ? (row.kind as AnniversaryKind)
      : 'custom',
    title: row.title,
    date: row.date,
    rules: parseRules(row.rules),
    remind: REMIND_ORDER.filter((r) => remind.includes(r)),
    pinned: row.pinned,
    createdAt: row.created_at,
  };
}

/** 맨 위에 보이는 것은 하나만: next가 올라가면 나머지는 내린다 */
function put(list: Anniversary[], next: Anniversary) {
  const others = list
    .filter((a) => a.id !== next.id)
    .map((a) => (next.pinned && a.pinned ? { ...a, pinned: false } : a));
  return [...others, next];
}

/** 받는 사이에 바꾼 것을 예전 답으로 덮지 않게 센다 */
let writes = 0;

export const useAnniversaryStore = create<AnniversaryState>()(
  persist(
    (set, get) => {
      const setList = (key: string, list: Anniversary[]) =>
        set({ bySpace: { ...get().bySpace, [key]: list } });
      const listOf = (key: string) => get().bySpace[key] ?? [];

      return {
        bySpace: {},

        load: async () => {
          // 저장해 둔 것을 읽기 전에 받아 적으면 '나만 보기'의 것이 사라진다
          await hydrated();
          const before = writes;
          const { data, error } = await supabase
            .from('anniversaries')
            .select('*');
          if (error) {
            // 받아 둔 것을 그대로 쓴다
            noteFailure(error);
            console.warn('[anniversary] load failed', error.message);
            return;
          }
          if (before !== writes) return get().load();
          const bySpace: BySpace = { [LOCAL_KEY]: listOf(LOCAL_KEY) };
          for (const row of data) {
            (bySpace[row.space_id] ??= []).push(fromRow(row));
          }
          set({ bySpace });
        },

        save: async (spaceId, input, id) => {
          const key = anniversaryKey(spaceId);
          const prev = listOf(key);
          const old = prev.find((a) => a.id === id);
          const next: Anniversary = {
            ...input,
            id: old?.id ?? randomUUID(),
            createdAt: old?.createdAt ?? new Date().toISOString(),
          };
          writes += 1;
          setList(key, put(prev, next));
          if (!spaceId) return;

          const fields = {
            kind: next.kind,
            title: next.title,
            date: next.date,
            rules: next.rules,
            remind: next.remind,
            pinned: next.pinned,
          };
          const table = () => supabase.from('anniversaries');
          const { error } = old
            ? await table().update(fields).eq('id', next.id)
            : await table().insert({
                ...fields,
                id: next.id,
                space_id: spaceId,
              });
          writes += 1;
          if (error) {
            noteFailure(error);
            setList(key, prev);
            throw error;
          }
          // 새로 올린 것이 저장된 뒤에 예전 것을 내린다 (실패해도 앱은 하나만 보여준다)
          const lowered = next.pinned
            ? prev.filter((a) => a.pinned && a.id !== next.id)
            : [];
          if (lowered.length > 0) {
            const { error: failed } = await table()
              .update({ pinned: false })
              .in(
                'id',
                lowered.map((a) => a.id)
              );
            writes += 1;
            if (failed) noteFailure(failed);
          }
        },

        remove: async (spaceId, id) => {
          const key = anniversaryKey(spaceId);
          const prev = listOf(key);
          writes += 1;
          setList(
            key,
            prev.filter((a) => a.id !== id)
          );
          if (!spaceId) return;
          const { error } = await supabase
            .from('anniversaries')
            .delete()
            .eq('id', id);
          writes += 1;
          if (error) {
            noteFailure(error);
            setList(key, prev);
            throw error;
          }
        },

        applyRow: (row) => {
          writes += 1;
          const next = fromRow(row);
          setList(row.space_id, [
            ...listOf(row.space_id).filter((a) => a.id !== row.id),
            next,
          ]);
        },

        applyDelete: (id) => {
          writes += 1;
          const entry = Object.entries(get().bySpace).find(
            ([key, list]) => key !== LOCAL_KEY && list.some((a) => a.id === id)
          );
          if (!entry) return;
          setList(
            entry[0],
            entry[1].filter((a) => a.id !== id)
          );
        },

        clear: () => set({ bySpace: {} }),
      };
    },
    {
      name: 'doit2-anniversaries',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ bySpace }) => ({ bySpace }),
    }
  )
);

/** 폰에 저장해 둔 것을 다 읽을 때까지 */
function hydrated() {
  const { persist: saved } = useAnniversaryStore;
  if (saved.hasHydrated()) return Promise.resolve();
  return new Promise<void>((resolve) => {
    const off = saved.onFinishHydration(() => {
      off();
      resolve();
    });
  });
}
