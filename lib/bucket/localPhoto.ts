import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

/** 앱 문서 폴더 안의 사진 폴더 (lib/bucket/photo.ts가 여기에 저장한다) */
export const PHOTO_DIR = 'photos';

/**
 * 저장해 둔 사진 주소를 지금 앱 폴더 기준으로 바꾼다.
 * 아이폰은 앱을 업데이트하면 앱 폴더 주소가 바뀐다. 파일은 새 폴더로 옮겨지지만
 * 전에 적어 둔 주소는 옛 폴더를 가리켜서, 파일 이름만 두고 앞부분을 새로 붙인다.
 */
export function moveToFolder(uri: string, documentUri: string) {
  const name = uri.match(/^file:\/\/.*\/Documents\/photos\/([^/?#]+)$/)?.[1];
  if (!name) return uri;
  return `${documentUri.replace(/\/+$/, '')}/${PHOTO_DIR}/${name}`;
}

/** 이 폰에 저장한 사진의 지금 주소 */
export function localPhotoUri(uri: string) {
  if (Platform.OS !== 'ios') return uri;
  return moveToFolder(uri, Paths.document.uri);
}

/**
 * 화면에 보여줄 폰 사진 주소. 파일이 없고 서버에 있는 사진이면 null (서버 사진을 쓴다).
 */
export function shownLocalUri(
  uri: string | null | undefined,
  path: string | null | undefined
) {
  if (!uri) return null;
  const local = localPhotoUri(uri);
  if (!path || Platform.OS === 'web' || !local.startsWith('file:')) {
    return local;
  }
  try {
    return new File(local).exists ? local : null;
  } catch {
    return null;
  }
}
