import { router } from 'expo-router';
import { useEffect } from 'react';

import { onNotificationOpen, registerForPush, type PushData } from '@/lib/push';
import { LOCAL_KEY, useBucketStore } from '@/store/useBucketStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { spacesSettled, useSpaceStore } from '@/store/useSpaceStore';

/** 알림을 누르면 그 공간으로 바꾸고 (하나면) 그 항목을 연다 */
export async function openFromNotification(data: PushData) {
  const { spaceId, itemId } = data;
  const anniversary = data.kind === 'anniversary';
  if (data.screen === 'inquiries') {
    // 관리자 모드를 거쳐야 PIN을 묻는다
    router.push('/admin');
    return;
  }
  if (data.specialDay) {
    router.push({ pathname: '/day/[key]', params: { key: data.specialDay } });
    return;
  }
  // 이번 주말 같이 고르기: 누가 골랐다는 알림과, 항목 없이 온 금요일 알림
  const weekend =
    !!spaceId &&
    (data.screen === 'weekend' ||
      data.kind === 'picked' ||
      (data.kind === 'weekend' && !itemId));
  // 화면부터 연다. 서버 답을 기다렸다 열면 누르고 몇 초 동안 아무 일도 없는 것처럼 보인다.
  // 폰에 저장해 둔 항목은 바로 보이고, 없으면 항목 화면이 '불러오고 있어요'를 보여주며 기다린다
  let here = true;
  if (spaceId !== undefined && spaceId !== useBucketStore.getState().spaceId) {
    // 이 폰에서 본 적 없는 공간이면 내 공간이 맞는지 목록을 받아 확인한다
    if (spaceId && !(spaceId in useBucketStore.getState().cache)) {
      await spacesSettled();
    }
    const { status, spaces } = useSpaceStore.getState();
    const mine =
      spaceId === null
        ? Boolean(itemId) || anniversary // '나만 보기'의 알림 (목표 날짜·주말 추천·기념일)
        : spaces.some((s) => s.id === spaceId) ||
          (status !== 'ready' && spaceId in useBucketStore.getState().cache);
    here = mine;
    if (mine) {
      // 로그인 전이거나 연결이 안 되면 바꾸기만 한다. 준비되면 SpaceSync가 그 공간 목록을 받는다
      if (status !== 'ready') useBucketStore.getState().showSpace(spaceId);
      else
        void useBucketStore
          .getState()
          .switchSpace(spaceId)
          .catch(() => {});
    }
  } else if (
    spaceId &&
    itemId &&
    useSpaceStore.getState().status === 'ready' &&
    !useBucketStore.getState().items.some((it) => it.id === itemId)
  ) {
    // 방금 누가 담은 항목이라 아직 폰에 없다
    void useBucketStore
      .getState()
      .pull()
      .catch(() => {});
  }
  if (weekend) {
    // 나간 공간이면 다른 공간의 고르기를 열지 않는다
    if (here) router.push('/weekend');
    else router.navigate('/');
  } else if (data.letterId) {
    router.push({
      pathname: '/anniversary/letter',
      params: { id: data.letterId },
    });
  } else if (anniversary && data.anniversaryId) {
    router.push({
      pathname: '/anniversary/edit',
      params: { id: data.anniversaryId, space: spaceId ?? LOCAL_KEY },
    });
  } else if (anniversary && !itemId) {
    router.push('/anniversary');
  } else if (itemId) {
    router.push({
      pathname: '/item/[id]',
      // 모두 되는 날이 생긴 알림이면 그 날로 정할지 묻고, 날짜를 묻는 알림이면 되는 날 고르는 창까지 연다
      params: data.decideDay
        ? { id: itemId, decide: data.decideDay }
        : data.pickDates
          ? { id: itemId, pick: '1' }
          : { id: itemId },
    });
  } else {
    router.navigate('/');
  }
}

/**
 * 화면 없이 알림만 챙기는 컴포넌트 (루트 레이아웃에 한 번).
 * - 공간에 들어가 있고 알림을 켜 두었으면 이 폰을 알림 받는 폰으로 등록한다
 * - 알림을 누르면 그 항목으로 간다
 */
export function PushSync() {
  const status = useSpaceStore((s) => s.status);
  const userId = useSpaceStore((s) => s.userId);
  const hasSpace = useSpaceStore((s) => s.spaces.length > 0);
  const pushEnabled = useSettingsStore((s) => s.pushEnabled);

  useEffect(() => {
    if (status !== 'ready' || !hasSpace || !pushEnabled) return;
    registerForPush().catch((e) => console.warn('[push] register failed', e));
  }, [status, userId, hasSpace, pushEnabled]);

  useEffect(() => {
    let off: (() => void) | undefined;
    let cancelled = false;
    onNotificationOpen((data) => void openFromNotification(data))
      .then((unsubscribe) => {
        if (cancelled) unsubscribe();
        else off = unsubscribe;
      })
      // 알림을 못 쓰는 앱이어도 앱은 그대로 돌아가게
      .catch((e) => console.warn('[push] open listener failed', e));
    return () => {
      cancelled = true;
      off?.();
    };
  }, []);

  return null;
}
