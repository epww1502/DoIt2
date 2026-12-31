import { act, create } from 'react-test-renderer';

import { QuickFill } from '@/components/bucket/QuickFill';
import type { BucketItem } from '@/lib/bucket/types';
import { usePlacePickStore } from '@/store/usePlacePickStore';

const mockPush = jest.fn();
let mockFocus: () => void = () => {};
jest.mock('expo-router', () => ({
  router: { push: (to: unknown) => mockPush(to) },
  useFocusEffect: (effect: () => void) => {
    mockFocus = effect;
  },
}));
jest.mock('@/components/atoms', () => ({
  Icon: () => null,
  Text: jest.requireActual('react-native').Text,
}));
jest.mock('@/components/bucket/QuickDateSheet', () => ({
  QuickDateSheet: () => null,
}));
jest.mock('@/hooks/useVoteTogether', () => ({
  useVoteTogether: () => undefined,
}));
const mockAsk = jest.fn(async (_ask: boolean) => true);
jest.mock('@/lib/reminders', () => ({
  ensureReminderPermission: (ask: boolean) => mockAsk(ask),
}));
const mockUpdate = jest.fn();
jest.mock('@/store/useBucketStore', () => ({
  useBucketStore: (pick: (s: unknown) => unknown) =>
    pick({ updateItem: mockUpdate }),
}));

const item = (extra: Partial<BucketItem> = {}) =>
  ({
    id: 'a',
    kind: 'place',
    title: '바다 보기',
    location: '',
    place: null,
    goal: null,
    ...extra,
  }) as BucketItem;
const place = {
  name: '경포해변',
  address: '강원 강릉시',
} as NonNullable<BucketItem['place']>;

async function render(it: BucketItem) {
  let tree!: ReturnType<typeof create>;
  await act(async () => {
    tree = create(<QuickFill item={it} />);
  });
  return tree;
}
const button = (tree: ReturnType<typeof create>, label: string) =>
  tree.root.findAll(
    (n) =>
      n.props.accessibilityLabel === label &&
      typeof n.props.onPress === 'function'
  )[0];

beforeEach(() => {
  jest.clearAllMocks();
  usePlacePickStore.setState({ picked: null });
});

it('장소 넣기 → 고르고 돌아오면 그 항목에 장소와 주소를 넣는다', async () => {
  const tree = await render(item());
  await act(async () => button(tree, '장소 넣기').props.onPress());
  expect(mockPush).toHaveBeenCalledWith({
    pathname: '/item/search-place',
    params: { q: '바다 보기' },
  });
  usePlacePickStore.getState().pick(place);
  await act(async () => mockFocus());
  expect(mockUpdate).toHaveBeenCalledWith('a', {
    place,
    location: '강원 강릉시',
  });
});

it('여기서 장소 찾기를 열지 않았으면 남아 있는 장소를 가져가지 않는다', async () => {
  await render(item());
  usePlacePickStore.getState().pick(place);
  await act(async () => mockFocus());
  expect(mockUpdate).not.toHaveBeenCalled();
});

it('이미 정한 것은 버튼이 사라진다', async () => {
  const dated = await render(
    item({ goal: { date: '2026-12-25', remind: [] } as BucketItem['goal'] })
  );
  expect(button(dated, '날짜 정하기')).toBeUndefined();
  expect(button(dated, '장소 넣기')).toBeDefined();
  const located = await render(item({ location: '강릉' }));
  expect(button(located, '장소 넣기')).toBeUndefined();
});
