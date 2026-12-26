import {
  applyTitleFont,
  fontFamiliesFor,
  fontStyle,
  FONT_WEIGHTS,
  REMOTE_FONTS,
  TITLE_FONTS,
  type TitleFont,
} from '@/constants/fonts';

describe('applyTitleFont (글씨체 고르기)', () => {
  afterEach(() => applyTitleFont('jua'));

  it('제목·굵은 글씨만 고른 글꼴로 바뀌고 보통 글씨는 그대로', () => {
    applyTitleFont('dohyeon');
    expect(FONT_WEIGHTS['700']).toBe('Round-DoHyeon');
    expect(FONT_WEIGHTS['400']).toBe('Pretendard-Regular');
    expect(FONT_WEIGHTS['500']).toBe('Pretendard-Medium');
  });

  it('모르는 값이 저장돼 있으면 기본(주아)으로', () => {
    applyTitleFont('없는글꼴' as never);
    expect(FONT_WEIGHTS['600']).toBe('Jua');
  });

  it('모든 글씨에 쓰면 보통·중간 글씨도 그 글씨체의 보통 굵기로', () => {
    applyTitleFont('ibmplex', true);
    expect(FONT_WEIGHTS['700']).toBe('IBMPlexSansKR-Bold');
    expect(FONT_WEIGHTS['400']).toBe('IBMPlexSansKR-Regular');
    expect(FONT_WEIGHTS['500']).toBe('IBMPlexSansKR-Medium');
    // 중간 굵기가 없으면 보통 굵기로
    applyTitleFont('nanumgothic', true);
    expect(FONT_WEIGHTS['500']).toBe('NanumGothic-Regular');
  });

  it('굵기가 하나뿐인 글씨체를 모든 글씨에 쓰면 모두 같은 글꼴', () => {
    applyTitleFont('jua', true);
    expect(FONT_WEIGHTS['400']).toBe('Jua');
    expect(FONT_WEIGHTS['500']).toBe('Jua');
  });

  it('다시 끄면 보통 글씨는 Pretendard로 돌아온다', () => {
    applyTitleFont('gaegu', true);
    applyTitleFont('gaegu', false);
    expect(FONT_WEIGHTS['400']).toBe('Pretendard-Regular');
    expect(FONT_WEIGHTS['700']).toBe('Round-Gaegu');
  });

  it('휴대폰 글씨체는 글꼴 이름 없이 굵기만 준다', () => {
    applyTitleFont('system');
    expect(fontStyle('700')).toEqual({ fontWeight: '700' });
    expect(fontStyle('400')).toEqual({ fontFamily: 'Pretendard-Regular' });
    applyTitleFont('system', true);
    expect(fontStyle('400')).toEqual({ fontWeight: '400' });
  });

  it('다른 글씨체는 fontWeight를 주지 않는다 (안드로이드에서 한 번 더 굵어진다)', () => {
    applyTitleFont('gaegu', true);
    expect(fontStyle('700')).toEqual({ fontFamily: 'Round-Gaegu' });
  });
});

describe('fontFamiliesFor (불러올 글꼴)', () => {
  it('제목만이면 굵은 글꼴 하나, 모든 글씨면 보통 굵기도', () => {
    expect(fontFamiliesFor('nanummyeongjo', false)).toEqual([
      'NanumMyeongjo-ExtraBold',
    ]);
    expect(fontFamiliesFor('nanummyeongjo', true)).toEqual([
      'NanumMyeongjo-ExtraBold',
      'NanumMyeongjo-Regular',
    ]);
  });

  it('굵기가 하나뿐이면 모든 글씨여도 하나, 휴대폰 글씨체는 없다', () => {
    expect(fontFamiliesFor('jua', true)).toEqual(['Jua']);
    expect(fontFamiliesFor('system', true)).toEqual([]);
  });
});

jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: jest.fn() }));
jest.mock('expo-font', () => ({ loadAsync: jest.fn(), isLoaded: jest.fn() }));
jest.mock('expo-file-system', () => ({}));
jest.mock('@/store/useSettingsStore', () => ({ useSettingsStore: {} }));

describe('글씨체 파일', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { TITLE_FILES, PREVIEW_FILES } = require('@/hooks/useFontsLoader');

  it('필요한 글꼴은 모두 앱에 들어 있거나 받을 주소가 있다', () => {
    const bundled = new Set<string>([
      ...Object.keys(TITLE_FILES).map(
        (f) => TITLE_FONTS[f as TitleFont].family
      ),
      'Pretendard-Bold',
      'Pretendard-Regular',
      'Pretendard-Medium',
    ]);
    for (const font of Object.keys(TITLE_FONTS) as TitleFont[]) {
      for (const family of fontFamiliesFor(font, true)) {
        expect([
          font,
          family,
          bundled.has(family) || family in REMOTE_FONTS,
        ]).toEqual([font, family, true]);
      }
    }
  });

  it('받는 글꼴의 미리보기는 고르는 창에서 쓰는 것만 있으면 된다', () => {
    for (const font of Object.keys(TITLE_FONTS) as TitleFont[]) {
      const def = TITLE_FONTS[font] as { family: string; regular?: string };
      for (const family of [def.family, def.regular]) {
        if (family && family in REMOTE_FONTS)
          expect([font, family, family in PREVIEW_FILES]).toEqual([
            font,
            family,
            true,
          ]);
      }
    }
  });
});
