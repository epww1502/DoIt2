/**
 * 편지에서 이 폰에만 두는 것: 쓰던 편지(임시 저장)와, 봉투를 이미 열어 본 편지.
 * 쓰던 편지는 서버에 올리지 않아서 다른 폰에서는 이어 쓸 수 없다.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { deletePhoto } from '@/lib/bucket/photo';

export type LetterDraft = {
  body: string;
  paper: string;
  /** 앱 폴더에 복사해 둔 사진 */
  photoUri: string | null;
};

/** 열어 본 것을 몇 개까지 기억할지 (넘치면 오래된 것부터 봉투가 다시 닫혀 보인다) */
const MAX_OPENED = 300;

type LetterState = {
  /** 기념일 id → 쓰던 편지 */
  drafts: Record<string, LetterDraft>;
  opened: string[];
  saveDraft: (anniversaryId: string, draft: LetterDraft) => void;
  /** 쓰던 편지와 그 사진을 지운다 */
  dropDraft: (anniversaryId: string) => void;
  markOpened: (letterId: string) => void;
  clear: () => void;
};

export const useLetterStore = create<LetterState>()(
  persist(
    (set, get) => ({
      drafts: {},
      opened: [],
      saveDraft: (anniversaryId, draft) => {
        const old = get().drafts[anniversaryId]?.photoUri;
        if (old && old !== draft.photoUri) deletePhoto(old);
        set({ drafts: { ...get().drafts, [anniversaryId]: draft } });
      },
      dropDraft: (anniversaryId) => {
        const { [anniversaryId]: old, ...drafts } = get().drafts;
        if (!old) return;
        deletePhoto(old.photoUri);
        set({ drafts });
      },
      markOpened: (letterId) => {
        const { opened } = get();
        if (opened.includes(letterId)) return;
        set({ opened: [...opened, letterId].slice(-MAX_OPENED) });
      },
      clear: () => {
        for (const d of Object.values(get().drafts)) deletePhoto(d.photoUri);
        set({ drafts: {}, opened: [] });
      },
    }),
    {
      name: 'doit2-letters',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ drafts, opened }) => ({ drafts, opened }),
    }
  )
);

/** 폰에 저장해 둔 것을 다 읽었는지. 그 전에는 열어 본 편지도 처음 보는 편지로 보인다 */
export const useLetterStoreReady = () =>
  useSyncExternalStore(
    (changed) => useLetterStore.persist.onFinishHydration(changed),
    () => useLetterStore.persist.hasHydrated(),
    () => false
  );
