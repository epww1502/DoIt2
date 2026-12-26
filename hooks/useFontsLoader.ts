import { BlackHanSans_400Regular } from '@expo-google-fonts/black-han-sans';
import { DoHyeon_400Regular } from '@expo-google-fonts/do-hyeon';
import { Gaegu_700Bold } from '@expo-google-fonts/gaegu';
import { Jua_400Regular } from '@expo-google-fonts/jua';
import { SingleDay_400Regular } from '@expo-google-fonts/single-day';
import { Sunflower_700Bold } from '@expo-google-fonts/sunflower';
import { YeonSung_400Regular } from '@expo-google-fonts/yeon-sung';
import * as Font from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';

import {
  applyTitleFont,
  fontFamiliesFor,
  TITLE_FONTS,
  type TitleFont,
} from '@/constants/fonts';
import { downloadedFontUri, isRemoteFont } from '@/lib/fontFiles';
import { useSettingsStore } from '@/store/useSettingsStore';

// 스플래시 자동 숨김 방지 (글꼴·저장된 데이터·업데이트 확인이 끝나면 루트 레이아웃에서 숨긴다)
SplashScreen.preventAutoHideAsync();

const PRETENDARD = {
  'Pretendard-Thin': require('../assets/fonts/Pretendard-Thin.otf'),
  'Pretendard-ExtraLight': require('../assets/fonts/Pretendard-ExtraLight.otf'),
  'Pretendard-Light': require('../assets/fonts/Pretendard-Light.otf'),
  'Pretendard-Regular': require('../assets/fonts/Pretendard-Regular.otf'),
  'Pretendard-Medium': require('../assets/fonts/Pretendard-Medium.otf'),
  'Pretendard-SemiBold': require('../assets/fonts/Pretendard-SemiBold.otf'),
  'Pretendard-Bold': require('../assets/fonts/Pretendard-Bold.otf'),
  'Pretendard-ExtraBold': require('../assets/fonts/Pretendard-ExtraBold.otf'),
  'Pretendard-Black': require('../assets/fonts/Pretendard-Black.otf'),
};

/** 앱에 들어 있는 제목 글씨체 파일 (고딕은 위 Pretendard-Bold를, 나머지 새 글씨체는 내려받아 쓴다) */
export const TITLE_FILES: Partial<Record<TitleFont, number>> = {
  jua: Jua_400Regular,
  dohyeon: DoHyeon_400Regular,
  gaegu: Gaegu_700Bold,
  sunflower: Sunflower_700Bold,
  blackhan: BlackHanSans_400Regular,
  singleday: SingleDay_400Regular,
  yeonsung: YeonSung_400Regular,
};

/**
 * 고르는 창의 미리보기 전용 글꼴: 내려받는 글꼴에서 미리보기 문장의 글자만 남긴 작은 파일.
 * 받기 전에도 어떤 모양인지 보여 주려고 넣었다. 미리보기 문장을 바꾸면 다시 만들어야 한다
 * (fonttools의 pyftsubset --text="<TitleFontSheet의 SAMPLE과 BODY_SAMPLE>")
 */
export const PREVIEW_FILES: Record<string, number> = {
  'Gaegu-Regular': require('../assets/fonts/preview/Gaegu_400Regular.ttf'),
  'Sunflower-Medium': require('../assets/fonts/preview/Sunflower_500Medium.ttf'),
  'NanumGothic-ExtraBold': require('../assets/fonts/preview/NanumGothic_800ExtraBold.ttf'),
  'NanumGothic-Regular': require('../assets/fonts/preview/NanumGothic_400Regular.ttf'),
  'IBMPlexSansKR-Bold': require('../assets/fonts/preview/IBMPlexSansKR_700Bold.ttf'),
  'IBMPlexSansKR-Regular': require('../assets/fonts/preview/IBMPlexSansKR_400Regular.ttf'),
  'NanumMyeongjo-ExtraBold': require('../assets/fonts/preview/NanumMyeongjo_800ExtraBold.ttf'),
  'NanumMyeongjo-Regular': require('../assets/fonts/preview/NanumMyeongjo_400Regular.ttf'),
};

/** 미리보기 글꼴의 이름 (진짜 글꼴과 이름이 같으면 진짜를 불러올 때 이 작은 파일이 남는다) */
export const previewFamily = (family: string) => `Preview-${family}`;

/** 고르는 창에서 미리 보여 주려고 앱에 든 제목 글씨체와 미리보기 글꼴을 모두 불러온다 */
export function loadAllTitleFonts() {
  const map: Record<string, number> = {};
  for (const [font, file] of Object.entries(TITLE_FILES)) {
    map[TITLE_FONTS[font as TitleFont].family] = file;
  }
  for (const [family, file] of Object.entries(PREVIEW_FILES)) {
    map[previewFamily(family)] = file;
  }
  return Font.loadAsync(map);
}

/** 글꼴 이름 → 앱에 든 파일. 내려받는 글꼴은 없다 */
function bundledFile(family: string): number | undefined {
  if (family in PRETENDARD)
    return PRETENDARD[family as keyof typeof PRETENDARD];
  const font = (Object.keys(TITLE_FONTS) as TitleFont[]).find(
    (f) => TITLE_FONTS[f].family === family
  );
  return font ? TITLE_FILES[font] : undefined;
}

/**
 * 고른 글씨체를 불러온다 (설정을 읽은 뒤에).
 * 내려받은 파일이 없으면(앱을 다시 깔았거나 폰을 옮겼을 때) 켤 때 받지 않고 기본 글씨로 연다.
 * 그 파일을 못 읽어도 기본 글씨로 연다. 설정은 그대로 두어서 다시 고르면 받는다
 */
async function loadAll() {
  const { titleFont, fontEverywhere } = useSettingsStore.getState();
  const files: Record<string, number | string> = {};
  let complete = true;
  for (const family of fontFamiliesFor(titleFont, fontEverywhere)) {
    const file = isRemoteFont(family)
      ? downloadedFontUri(family)
      : bundledFile(family);
    if (file === undefined || file === null) complete = false;
    else files[family] = file;
  }
  if (complete) {
    try {
      applyTitleFont(titleFont, fontEverywhere);
      await Font.loadAsync({ ...PRETENDARD, ...files });
      return;
    } catch (e) {
      console.warn('[fonts] chosen font failed, using default', e);
    }
  }
  applyTitleFont('jua');
  await Font.loadAsync({
    ...PRETENDARD,
    [TITLE_FONTS.jua.family]: Jua_400Regular,
  });
}

export function useFontsLoader() {
  const [fontsLoaded, setLoaded] = useState(false);
  const [fontError, setError] = useState<Error | null>(null);

  useEffect(() => {
    let cancelled = false;
    const run = () =>
      loadAll()
        .then(() => !cancelled && setLoaded(true))
        .catch((e: Error) => !cancelled && setError(e));
    // 저장된 설정(고른 글씨체)을 다 읽은 뒤에 불러온다
    if (useSettingsStore.persist.hasHydrated()) {
      void run();
      return () => {
        cancelled = true;
      };
    }
    const stop = useSettingsStore.persist.onFinishHydration(() => void run());
    return () => {
      cancelled = true;
      stop();
    };
  }, []);

  return { fontsLoaded, fontError };
}
