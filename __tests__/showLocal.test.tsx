import React, { act } from 'react';
import TestRenderer from 'react-test-renderer';

import { useShowLocal } from '@/hooks/useShowLocal';
import type { Anniversary } from '@/lib/anniversary/types';
import type { BucketItem } from '@/lib/bucket/types';
import { useAnniversaryStore } from '@/store/useAnniversaryStore';
import { LOCAL_KEY, useBucketStore } from '@/store/useBucketStore';
import { type Space, useSpaceStore } from '@/store/useSpaceStore';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('@/lib/supabase/client', () => ({
  isSupabaseConfigured: false,
  supabase: {},
}));

const item = { id: 'i1' } as BucketItem;

/** 공간 s1을 보고 있고 '나만 보기'는 빈 상태에서 시작한다 */
beforeEach(() => {
  useSpaceStore.setState({ spaces: [{ id: 's1' } as Space] });
  useBucketStore.setState({ spaceId: 's1', cache: {}, localTrash: [] });
  useAnniversaryStore.setState({ bySpace: {} });
});

function shown() {
  let value: boolean | undefined;
  function Probe() {
    value = useShowLocal();
    return null;
  }
  act(() => {
    TestRenderer.create(<Probe />);
  });
  return value;
}

it("공간이 있고 '나만 보기'가 비어 있으면 숨긴다", () => {
  expect(shown()).toBe(false);
});

it('폰에 담아 둔 항목·기념일·휴지통이 하나라도 있으면 보여준다', () => {
  useBucketStore.setState({ cache: { [LOCAL_KEY]: [item] } });
  expect(shown()).toBe(true);
  useBucketStore.setState({
    cache: {},
    localTrash: [{ item, deletedAt: '2026-12-27T00:00:00Z' }],
  });
  expect(shown()).toBe(true);
  useBucketStore.setState({ localTrash: [] });
  useAnniversaryStore.setState({
    bySpace: { [LOCAL_KEY]: [{ id: 'a1' } as Anniversary] },
  });
  expect(shown()).toBe(true);
});

it('지금 보고 있거나 공간이 없으면 보여준다', () => {
  useBucketStore.setState({ spaceId: null });
  expect(shown()).toBe(true);
  useBucketStore.setState({ spaceId: 's1' });
  useSpaceStore.setState({ spaces: [] });
  expect(shown()).toBe(true);
});
