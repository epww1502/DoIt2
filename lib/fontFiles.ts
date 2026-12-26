import { Directory, File, Paths } from 'expo-file-system';
import * as Font from 'expo-font';
import { Platform } from 'react-native';

import { REMOTE_FONTS } from '@/constants/fonts';

/**
 * 내려받는 글꼴 파일 (고른 사람만 받아서 휴대폰에 둔다).
 * 캐시는 폰이 비울 수 있어서 문서 폴더에 둔다. 앱을 지우면 같이 없어진다
 */
function fontFile(family: string) {
  return new File(new Directory(Paths.document, 'fonts'), `${family}.ttf`);
}

/** 앱에 들어 있지 않고 내려받아야 하는 글꼴인지 */
export function isRemoteFont(family: string) {
  return family in REMOTE_FONTS;
}

/** 내려받은 파일이 있으면 그 주소. 없으면 null (웹은 바로 주소로 불러온다) */
export function downloadedFontUri(family: string): string | null {
  const remote = REMOTE_FONTS[family];
  if (!remote) return null;
  if (Platform.OS === 'web') return remote.url;
  try {
    const file = fontFile(family);
    return file.exists && (file.size ?? 0) > 0 ? file.uri : null;
  } catch {
    return null;
  }
}

/** 아직 받지 않은 것들의 대략의 크기 (MB). 다 받았으면 0 */
export function missingFontMb(families: string[]) {
  return families
    .filter((f) => isRemoteFont(f) && !downloadedFontUri(f))
    .reduce((sum, f) => sum + REMOTE_FONTS[f].mb, 0);
}

/**
 * 고른 글씨체에 필요한 글꼴을 받아 두고 불러 본다. 하나라도 못 받으면 던진다.
 * 앱을 켤 때는 부르지 않는다: 켤 때 받으면 인터넷이 느릴 때 첫 화면이 오래 멈춘다
 */
export async function ensureFonts(families: string[]) {
  const map: Record<string, string> = {};
  for (const family of families) {
    const remote = REMOTE_FONTS[family];
    if (!remote) continue;
    let uri = downloadedFontUri(family);
    if (!uri) {
      // 받는 동안은 임시 파일에 쓰고 다 받은 뒤에 옮겨서, 받다 만 파일이 남지 않는다
      const dir = new Directory(Paths.document, 'fonts');
      if (!dir.exists) dir.create({ intermediates: true });
      const out = await File.downloadFileAsync(remote.url, fontFile(family), {
        idempotent: true,
      });
      uri = out.uri;
    }
    if (!Font.isLoaded(family)) map[family] = uri;
  }
  if (Object.keys(map).length > 0) await Font.loadAsync(map);
}
