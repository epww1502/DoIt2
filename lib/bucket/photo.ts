import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { localPhotoUri, PHOTO_DIR } from '@/lib/bucket/localPhoto';
import { takenDay } from '@/lib/bucket/photoDate';
import { showAlert } from '@/lib/dialog';

/**
 * 사진을 하나도 못 받았을 때 안내. 아이폰은 iCloud에만 있는 사진을 고르면 원본을 받아 와야 하는데,
 * 여러 장 중 한 장만 못 받아도 폰의 사진 고르기 화면이 통째로 실패를 돌려준다 (어느 사진인지도 모른다).
 * 그래서 나눠서 골라 보라고 알려 준다.
 */
export function showPhotoLoadError() {
  showAlert(
    '사진을 받지 못했어요',
    'iCloud에만 있는 사진은 인터넷이 연결돼 있어야 받을 수 있어요. ' +
      '여러 장을 골랐다면 한두 장씩 나눠서 골라 보세요. 안 되는 사진은 사진 앱에서 한 번 열어 다 받은 뒤 다시 골라 주세요.'
  );
}

/** 고른 것 중 몇 장만 못 넣었을 때 안내 (나머지는 넣었다) */
export function showSomePhotosFailed(failed: number) {
  if (failed <= 0) return;
  showAlert(
    `사진 ${failed}장을 넣지 못했어요`,
    '나머지 사진은 넣었어요. 빠진 사진만 다시 골라 주세요.'
  );
}

/**
 * 앨범에서 사진 1장을 고른다 (자르기 포함). 고른 파일은 임시 폴더에 있어 지워질 수 있으므로
 * 앱 문서 폴더로 복사한 뒤 그 uri를 돌려준다. 취소하면 null.
 */
export async function pickPhoto({
  aspect = [4, 3],
}: {
  /** 자르기 비율. 기록 사진은 4:3, 공간 아이콘은 1:1 */
  aspect?: [number, number];
} = {}): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect,
    quality: 1,
  });
  if (result.canceled) return null;
  return saveAsset(result.assets[0]);
}

/**
 * 앨범에서 사진을 여러 장 고른다 (자르기 없이). 앱 문서 폴더에 복사한 uri들.
 * 취소하면 빈 목록. 저장하지 못한 사진은 건너뛰고 몇 장인지 failed로 알려준다 (모두 실패하면 던진다).
 * days는 uris와 같은 순서로 찍은 날 (YYYY-MM-DD). 모르면 null (웹에서는 늘 모른다).
 */
export async function pickPhotos(
  limit: number
): Promise<{ uris: string[]; days: (string | null)[]; failed: number }> {
  if (limit <= 0) return { uris: [], days: [], failed: 0 };
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    selectionLimit: limit,
    orderedSelection: true,
    quality: 1,
    exif: true,
  });
  if (result.canceled) return { uris: [], days: [], failed: 0 };
  const uris: string[] = [];
  const days: (string | null)[] = [];
  let failed = 0;
  let lastError: unknown;
  for (const asset of result.assets.slice(0, limit)) {
    try {
      uris.push(await saveAsset(asset));
      days.push(takenDay(asset.exif));
    } catch (e) {
      failed += 1;
      lastError = e;
    }
  }
  if (uris.length === 0 && failed > 0) throw lastError;
  return { uris, days, failed };
}

/** 고른 사진을 줄여서 앱 문서 폴더로 복사하고 그 uri를 돌려준다 */
function saveAsset(asset: ImagePicker.ImagePickerAsset) {
  return savePhotoFile(asset.uri, asset.width, asset.height);
}

/**
 * 다른 앱에서 공유로 넘어온 사진 파일을 앱 문서 폴더로 줄여 복사한다 (0.3.1 빌드부터).
 * 크기를 모르면 한 번 열어서 잰다. 경로에 file://이 없으면 붙인다.
 */
export async function saveSharedPhoto(
  path: string,
  width?: number | null,
  height?: number | null
) {
  const uri = path.includes('://') ? path : `file://${path}`;
  if (width && height) return savePhotoFile(uri, width, height);
  const probe = await ImageManipulator.manipulate(uri).renderAsync();
  return savePhotoFile(uri, probe.width, probe.height);
}

async function savePhotoFile(uri: string, width: number, height: number) {
  // 저장 공간·데이터를 아끼려고 긴 쪽 1080px, JPEG 0.7로 줄인다 (장당 수 MB → 100KB 안팎)
  const resized = await shrinkPhoto(uri, width, height);

  const folder = new Directory(Paths.document, PHOTO_DIR);
  folder.create({ idempotent: true, intermediates: true });
  // 여러 장을 한 번에 저장해도 이름이 겹치지 않게 뒤에 무작위 글자를 붙인다
  const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const target = new File(folder, name);
  const source = new File(resized);
  await source.copy(target, { overwrite: true });
  // 줄이면서 만든 임시 파일은 지운다
  if (resized !== uri) deletePhoto(resized);
  return target.uri;
}

/** 사진 긴 쪽 최대 길이(px)와 JPEG 압축률 */
const MAX_PHOTO_SIDE = 1080;
const PHOTO_COMPRESS = 0.7;

/** 긴 쪽이 MAX_PHOTO_SIDE를 넘으면 줄이고, JPEG로 압축한 임시 파일 uri */
async function shrinkPhoto(uri: string, width: number, height: number) {
  const context = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > MAX_PHOTO_SIDE) {
    context.resize(
      width >= height ? { width: MAX_PHOTO_SIDE } : { height: MAX_PHOTO_SIDE }
    );
  }
  const image = await context.renderAsync();
  const saved = await image.saveAsync({
    compress: PHOTO_COMPRESS,
    format: SaveFormat.JPEG,
  });
  return saved.uri;
}

/** 앱 폴더에 복사해 둔 사진을 지운다. 이미 없으면 무시. */
export function deletePhoto(uri: string | null | undefined) {
  if (!uri) return;
  try {
    const file = new File(localPhotoUri(uri));
    if (file.exists) file.delete();
  } catch {
    // 지우기 실패는 치명적이지 않아서 무시
  }
}
