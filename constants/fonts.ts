import type { TextStyle } from 'react-native';

/**
 * 고를 수 있는 글씨체.
 * - family: 굵은 글씨(600 이상)와 제목에 쓰는 글꼴
 * - regular·medium: '모든 글씨에 쓰기'를 켰을 때 보통(400 이하)·중간(500) 글씨에 쓰는 글꼴
 * - single: 굵기가 하나뿐이다. 모든 글씨에 쓰면 굵은 글씨와 보통 글씨가 같아진다
 * - system: 폰에 설정한 글씨체 (글꼴 이름 없이 굵기만 준다)
 * 글꼴마다 이름을 따로 둔다: 같은 이름에 다른 파일을 넣으면 폰이 예전 글꼴을 기억하고 있어서 안 바뀐다
 */
type FontDef = {
  label: string;
  hint: string;
  family: string;
  regular?: string;
  medium?: string;
  single?: true;
  system?: true;
  /** 새로 넣은 글씨체 (NEW 표시) */
  isNew?: true;
};

export const TITLE_FONTS = {
  jua: { label: '주아', hint: '동글동글', family: 'Jua', single: true },
  dohyeon: {
    label: '도현',
    hint: '또박또박 굵게',
    family: 'Round-DoHyeon',
    single: true,
  },
  gaegu: {
    label: '개구',
    hint: '손글씨',
    family: 'Round-Gaegu',
    regular: 'Gaegu-Regular',
  },
  sunflower: {
    label: '해바라기',
    hint: '단정하게',
    family: 'Round-Sunflower',
    regular: 'Sunflower-Medium',
  },
  blackhan: {
    label: '검은고딕',
    hint: '아주 굵게',
    family: 'Round-BlackHan',
    single: true,
  },
  singleday: {
    label: '싱글데이',
    hint: '귀여운 손글씨',
    family: 'Round-SingleDay',
    single: true,
  },
  yeonsung: {
    label: '연성',
    hint: '붓글씨',
    family: 'Round-YeonSung',
    single: true,
  },
  gothic: {
    label: '고딕',
    hint: '깔끔하게',
    family: 'Pretendard-Bold',
    regular: 'Pretendard-Regular',
    medium: 'Pretendard-Medium',
  },
  system: {
    label: '휴대폰 글씨체',
    hint: '폰에 설정한 그대로',
    family: '',
    system: true,
    isNew: true,
  },
  nanumgothic: {
    label: '나눔고딕',
    hint: '반듯하게',
    family: 'NanumGothic-ExtraBold',
    regular: 'NanumGothic-Regular',
    isNew: true,
  },
  ibmplex: {
    label: 'IBM 플렉스',
    hint: '깔끔한 고딕',
    family: 'IBMPlexSansKR-Bold',
    regular: 'IBMPlexSansKR-Regular',
    medium: 'IBMPlexSansKR-Medium',
    isNew: true,
  },
  nanummyeongjo: {
    label: '나눔명조',
    hint: '반듯한 명조',
    family: 'NanumMyeongjo-ExtraBold',
    regular: 'NanumMyeongjo-Regular',
    isNew: true,
  },
} as const satisfies Record<string, FontDef>;
export type TitleFont = keyof typeof TITLE_FONTS;

/** 이름으로 글씨체 정보를 찾는다. 모르는 값이 저장돼 있으면 기본(주아) */
export function fontDef(font: TitleFont): FontDef {
  return (TITLE_FONTS as Record<string, FontDef>)[font] ?? TITLE_FONTS.jua;
}

/**
 * 앱에 넣지 않고 고른 사람만 내려받는 글꼴 (모두 넣으면 업데이트가 수십 MB 커진다).
 * Supabase 공개 버킷 'fonts'에 올려 둔 파일이다 (supabase/migrations/20261226120000_fonts_bucket.sql).
 * 파일은 @expo-google-fonts 패키지의 것을 그대로 올렸다. 바꾸려면 새 이름으로 올린다 (폰이 예전 파일을 갖고 있다).
 * mb는 받는 중에 보여 주는 대략의 크기
 */
const FONT_BASE = `${process.env.EXPO_PUBLIC_SUPABASE_URL ?? ''}/storage/v1/object/public/fonts`;
const remote = (file: string, mb: number) => ({
  url: `${FONT_BASE}/${file}`,
  mb,
});
export const REMOTE_FONTS: Record<string, { url: string; mb: number }> = {
  'Gaegu-Regular': remote('Gaegu_400Regular.ttf', 3),
  'Sunflower-Medium': remote('Sunflower_500Medium.ttf', 0.7),
  'NanumGothic-ExtraBold': remote('NanumGothic_800ExtraBold.ttf', 2),
  'NanumGothic-Regular': remote('NanumGothic_400Regular.ttf', 2),
  'IBMPlexSansKR-Bold': remote('IBMPlexSansKR_700Bold.ttf', 2.7),
  'IBMPlexSansKR-Regular': remote('IBMPlexSansKR_400Regular.ttf', 2.7),
  'IBMPlexSansKR-Medium': remote('IBMPlexSansKR_500Medium.ttf', 2.7),
  'NanumMyeongjo-ExtraBold': remote('NanumMyeongjo_800ExtraBold.ttf', 3),
  'NanumMyeongjo-Regular': remote('NanumMyeongjo_400Regular.ttf', 3),
};

/** 고른 글씨체를 쓰려면 불러와야 하는 글꼴 이름들 (휴대폰 글씨체는 없다) */
export function fontFamiliesFor(font: TitleFont, everywhere: boolean) {
  const def = fontDef(font);
  if (def.system) return [];
  const out = new Set([def.family]);
  if (everywhere && !def.single) {
    if (def.regular) out.add(def.regular);
    if (def.medium) out.add(def.medium);
  }
  return [...out];
}

type Weight =
  '100' | '200' | '300' | '400' | '500' | '600' | '700' | '800' | '900';

const PRETENDARD: Record<Weight, string> = {
  '100': 'Pretendard-Thin',
  '200': 'Pretendard-ExtraLight',
  '300': 'Pretendard-Light',
  '400': 'Pretendard-Regular',
  '500': 'Pretendard-Medium',
  '600': 'Pretendard-SemiBold',
  '700': 'Pretendard-Bold',
  '800': 'Pretendard-ExtraBold',
  '900': 'Pretendard-Black',
};

/**
 * 굵기마다 쓰는 글꼴. 빈 문자열이면 휴대폰 글씨체 (fontStyle이 글꼴 이름 대신 굵기를 준다).
 * 직접 읽지 말고 fontStyle()을 쓴다
 */
export const FONT_WEIGHTS: Record<Weight, string> = {
  '100': PRETENDARD['100'],
  '200': PRETENDARD['200'],
  '300': PRETENDARD['300'],
  '400': PRETENDARD['400'],
  '500': PRETENDARD['500'],
  '600': TITLE_FONTS.jua.family,
  '700': TITLE_FONTS.jua.family,
  '800': TITLE_FONTS.jua.family,
  '900': TITLE_FONTS.jua.family,
};

export type FontWeight = Weight;

/** variant마다 쓰는 굵기 (제목은 고른 글씨체, 나머지는 본문 글씨) */
export const VARIANT_WEIGHT: Record<
  | 'default'
  | 'display'
  | 'title'
  | 'heading'
  | 'subheading'
  | 'body'
  | 'caption'
  | 'label'
  | 'small'
  | 'tiny'
  | 'muted'
  | 'link',
  Weight
> = {
  default: '400',
  display: '700',
  title: '700',
  heading: '700',
  subheading: '700',
  body: '400',
  caption: '500',
  label: '500',
  small: '400',
  tiny: '400',
  muted: '400',
  link: '400',
};

export type TextVariant = keyof typeof VARIANT_WEIGHT;

/**
 * 그 굵기로 쓸 글자 모양. 휴대폰 글씨체면 글꼴 이름 없이 굵기만 준다.
 * 글꼴 파일이 굵기마다 따로 있는 글씨체에 fontWeight를 같이 주면 안드로이드가 한 번 더 굵게 그려서 주지 않는다
 */
export function fontStyle(weight: Weight): TextStyle {
  const family = FONT_WEIGHTS[weight];
  return family ? { fontFamily: family } : { fontWeight: weight };
}

/**
 * 고른 글씨체를 굵기마다 끼워 넣는다. 앱을 켤 때 글꼴을 불러오기 전에 한 번만 부른다.
 * everywhere: '모든 글씨에 쓰기'. 끄면 굵은 글씨·제목만 바꾸고 보통 글씨는 Pretendard.
 * 굵기가 하나뿐인 글씨체는 보통 글씨에도 같은 글꼴을 쓴다.
 * ponytail: 화면 코드가 그릴 때 FONT_WEIGHTS를 읽어서, 켤 때 한 번 바꾸면 전부 따라간다.
 * 그래서 바꾸면 앱을 다시 불러와야 적용된다. 바로 바꾸고 싶어지면 글씨체를 context로 내려야 한다
 */
export function applyTitleFont(font: TitleFont, everywhere = false) {
  const def = fontDef(font);
  const bold = def.system ? '' : def.family;
  for (const w of ['600', '700', '800', '900'] as const) FONT_WEIGHTS[w] = bold;
  let regular: string | null = null;
  let medium: string | null = null;
  if (everywhere) {
    if (def.system) regular = medium = '';
    else if (def.single) regular = medium = def.family;
    else if (def.regular) {
      regular = def.regular;
      medium = def.medium ?? def.regular;
    }
  }
  for (const w of ['100', '200', '300', '400'] as const)
    FONT_WEIGHTS[w] = regular ?? PRETENDARD[w];
  FONT_WEIGHTS['500'] = medium ?? PRETENDARD['500'];
}
