/** 앱 업데이트로 폰 사진을 못 찾을 때, 서버 사진으로 바꿔 보여주는지 */
import { useEffect } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { PhotoImage, usePhotoState } from '@/components/bucket/DonePhoto';
import { loadPhotoUrl } from '@/lib/photoCache';

let mockLocal: string | null = null;
jest.mock('@/lib/bucket/localPhoto', () => ({
  shownLocalUri: (uri: string | null) => (uri ? mockLocal : null),
}));
jest.mock('@/lib/photoCache', () => ({
  loadPhotoUrl: jest.fn(async () => 'https://server/1.jpg'),
  forgetPhotoUrl: jest.fn(),
  photoImageSource: (uri: string | null) => (uri ? { uri } : undefined),
}));
jest.mock('@/lib/connection', () => ({ noteFailure: jest.fn() }));
jest.mock('@/store/usePhotoViewerStore', () => ({
  openPhotoViewer: jest.fn(),
}));
jest.mock('expo-image', () => ({ Image: 'ExpoImage' }));
jest.mock('@/components/atoms', () => ({ Icon: 'Icon', Text: 'Text' }));

const photo = { uri: 'file:///old/1.jpg', path: 's/1.jpg' };
const onUri = jest.fn();
function Probe() {
  const { uri } = usePhotoState(photo.uri, photo.path);
  useEffect(() => onUri(uri), [uri]);
  return null;
}

beforeEach(() => {
  onUri.mockClear();
  jest.mocked(loadPhotoUrl).mockClear();
});

test('폰 파일이 없으면 바로 서버 사진을 받는다', async () => {
  mockLocal = null;
  await act(async () => void create(<Probe />));
  expect(onUri).toHaveBeenLastCalledWith('https://server/1.jpg');
});

test('폰 파일이 있으면 서버에 묻지 않는다', async () => {
  mockLocal = 'file:///new/1.jpg';
  await act(async () => void create(<Probe />));
  expect(onUri).toHaveBeenLastCalledWith('file:///new/1.jpg');
  expect(loadPhotoUrl).not.toHaveBeenCalled();
});

test('폰 파일이 깨졌으면 다시 시도할 때 서버 사진으로 바뀐다', async () => {
  mockLocal = 'file:///new/1.jpg';
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<PhotoImage photo={photo} />);
  });
  const image = () => tree.root.findAll((n) => String(n.type) === 'ExpoImage');
  act(() => image()[0].props.onError());
  expect(image()).toHaveLength(0);
  await act(async () => {
    tree.root
      .findAll((n) => n.props.accessibilityLabel === '사진 다시 불러오기')[0]
      .props.onPress();
  });
  expect(image()[0].props.source.uri).toBe('https://server/1.jpg');
});
