import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo } from 'react';
import { AppState } from 'react-native';

import { mergeSpaces, type PlacedItem } from '@/lib/bucket/allSpaces';
import { useBucketStore } from '@/store/useBucketStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useSpaceStore } from '@/store/useSpaceStore';

/** 전체 보기가 켜져 있는지. 들어간 공간이 하나도 없으면 모을 게 없으니 꺼진 것으로 본다 */
export function useAllSpacesOn() {
  const on = useSettingsStore((s) => s.allSpaces);
  const noSpaces = useSpaceStore(
    (s) => s.status === 'ready' && s.spaces.length === 0
  );
  return on && !noSpaces;
}

/** 전체 보기에서 모을 공간들. 서버에서 아직 못 받았으면 지난번에 알던 공간들 */
export function useAllSpaceList() {
  const status = useSpaceStore((s) => s.status);
  const spaces = useSpaceStore((s) => s.spaces);
  const known = useSettingsStore((s) => s.knownSpaces);
  return status === 'ready' || spaces.length > 0 ? spaces : known;
}

/** 모든 공간의 항목 ('나만 보기' 포함) */
export function useAllItems(): PlacedItem[] {
  const items = useBucketStore((s) => s.items);
  const cache = useBucketStore((s) => s.cache);
  const current = useBucketStore((s) => s.spaceId);
  const spaces = useAllSpaceList();
  return useMemo(
    () =>
      mergeSpaces({
        items,
        cache,
        current,
        spaceIds: spaces.map((s) => s.id),
      }),
    [items, cache, current, spaces]
  );
}

/** 지금 보고 있지 않은 공간들을 새로 받는다 (연결돼 있을 때만) */
export async function refreshOtherSpaces() {
  const { status, spaces } = useSpaceStore.getState();
  if (status !== 'ready') return;
  await useBucketStore.getState().pullOthers(spaces.map((s) => s.id));
}

/**
 * 전체 보기 화면이 보이는 동안 나머지 공간을 새로 받는다: 화면을 열 때, 앱으로 돌아올 때.
 * (지금 공간은 SpaceSync가 실시간으로 맞춘다)
 */
export function useAllSpacesSync() {
  const status = useSpaceStore((s) => s.status);
  const spaces = useSpaceStore((s) => s.spaces);
  // 이름이나 인원이 아니라 들어간 공간이 바뀌었을 때만 다시 받는다
  const ids = spaces.map((s) => s.id).join();

  useFocusEffect(
    useCallback(() => {
      if (status !== 'ready' || !ids) return;
      void refreshOtherSpaces();
      const sub = AppState.addEventListener('change', (state) => {
        if (state === 'active') void refreshOtherSpaces();
      });
      return () => sub.remove();
    }, [status, ids])
  );

  useEffect(() => {
    if (status !== 'ready') return;
    useSettingsStore
      .getState()
      .setKnownSpaces(
        spaces.map(({ id, name, emoji }) => ({ id, name, emoji }))
      );
  }, [status, spaces]);
}

/**
 * 전체 보기에서 항목 화면을 열거나 고치기 전에 그 항목의 공간으로 바꾼다.
 * 항목·기록 화면은 지금 공간만 다룬다. 새 목록은 SpaceSync가 받는다
 */
export function enterSpaceOf(spaceId: string | null) {
  useBucketStore.getState().showSpace(spaceId);
}

export function openPlaced({ spaceId, item }: PlacedItem) {
  enterSpaceOf(spaceId);
  router.push({ pathname: '/item/[id]', params: { id: item.id } });
}
