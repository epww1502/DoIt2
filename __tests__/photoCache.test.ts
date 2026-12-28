/** 다시 시도한 사진은 폰에 저장된 파일을 믿지 않고 서버에서 새로 받는지 */
import { Image } from 'expo-image';
import { Platform } from 'react-native';

import {
  forgetPhotoUrl,
  loadPhotoUrl,
  photoImageSource,
} from '@/lib/photoCache';

jest.mock('expo-image', () => ({
  Image: { getCachePathAsync: jest.fn(async () => '/cache/a.jpg') },
}));
jest.mock('@/lib/supabase/bucketRemote', () => ({
  getPhotoUrls: jest.fn(
    async (paths: string[]) => new Map(paths.map((p) => [p, `https://s/${p}`]))
  ),
}));

test('다시 시도하면 폰에 저장된 파일 대신 서버 링크를 받는다', async () => {
  Platform.OS = 'ios';
  expect(await loadPhotoUrl('a')).toBe('file:///cache/a.jpg');
  forgetPhotoUrl('a');
  const url = await loadPhotoUrl('a');
  expect(url).toBe('https://s/a');
  expect(photoImageSource(url)).toEqual({ uri: url });
  expect(Image.getCachePathAsync).toHaveBeenCalledTimes(1);
});
