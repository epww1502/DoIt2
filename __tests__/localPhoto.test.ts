/** 앱을 업데이트해 폴더 주소가 바뀐 뒤에도 폰에 있는 사진을 찾는지 */
import { Platform } from 'react-native';

import {
  localPhotoUri,
  moveToFolder,
  shownLocalUri,
} from '@/lib/bucket/localPhoto';

const mockFiles = new Set<string>();
jest.mock('expo-file-system', () => ({
  Paths: { document: { uri: 'file:///var/Application/NEW/Documents/' } },
  File: class {
    uri: string;
    constructor(uri: string) {
      this.uri = uri;
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
  },
}));

const OLD = 'file:///var/Application/OLD/Documents/photos/1-a.jpg';
const NEW = 'file:///var/Application/NEW/Documents/photos/1-a.jpg';

beforeEach(() => {
  mockFiles.clear();
  Platform.OS = 'ios';
});

test('옛 폴더 주소를 지금 폴더로 바꾼다', () => {
  expect(moveToFolder(OLD, 'file:///var/Application/NEW/Documents')).toBe(NEW);
  expect(localPhotoUri(OLD)).toBe(NEW);
  expect(localPhotoUri(NEW)).toBe(NEW);
});

test('사진 폴더 밖의 주소는 그대로 둔다', () => {
  for (const uri of [
    'file:///var/Application/OLD/Library/Caches/x.jpg',
    'file:///var/Application/OLD/Documents/fonts/a.ttf',
    'https://example.com/Documents/photos/1-a.jpg',
  ]) {
    expect(localPhotoUri(uri)).toBe(uri);
  }
});

test('안드로이드 주소는 그대로 둔다', () => {
  Platform.OS = 'android';
  expect(localPhotoUri(OLD)).toBe(OLD);
});

test('파일이 있으면 폰 사진, 없으면 서버 사진을 쓴다', () => {
  expect(shownLocalUri(OLD, 's/1.jpg')).toBeNull();
  mockFiles.add(NEW);
  expect(shownLocalUri(OLD, 's/1.jpg')).toBe(NEW);
});

test('서버에 없는 사진은 파일이 안 보여도 폰 주소를 돌려준다', () => {
  expect(shownLocalUri(OLD, null)).toBe(NEW);
  expect(shownLocalUri(null, 's/1.jpg')).toBeNull();
});
