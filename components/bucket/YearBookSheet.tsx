import { Image } from 'expo-image';
import { Star } from 'lucide-react-native';
import dayjs from 'dayjs';
import { memo, useEffect, useRef, useState } from 'react';
import { Text as RNText, View } from 'react-native';

import { CategoryIcon } from '@/components/bucket/CategoryIcon';
import { usePhotoState } from '@/components/bucket/DonePhoto';
import { RecapArt } from '@/components/bucket/RecapArt';
import { categoryTint } from '@/constants/categoryTint';
import { FONT_WEIGHTS } from '@/constants/fonts';
import {
  BOOK_COVER_HEIGHT,
  BOOK_FOOTER,
  BOOK_LINE_HEIGHT,
  BOOK_MONTH_HEIGHT,
  BOOK_TOP,
  BOOK_WIDTH,
  type BookDensity,
  type BookSheet,
} from '@/lib/bucket/yearBook';
import {
  getCategory,
  recordPhotos,
  type BucketItem,
  type RecordPhoto,
} from '@/lib/bucket/types';
import type { RecapTheme } from '@/lib/bucket/recapTheme';
import type { YearRecap } from '@/lib/bucket/yearRecap';
import { photoImageSource } from '@/lib/photoCache';

/** 다크 모드와 상관없이 늘 같은 색으로 (저장한 그림이 같게) */
const WHITE = '#FFFFFF';
const INK = '#191F28';
const MUTED = '#6B7684';
const LINE = '#EEF0F3';
const STAR = '#FFB331';

/** 사진을 이만큼 기다려도 안 오면 그림으로 대신하고 내보낸다 */
const PHOTO_WAIT_MS = 15_000;

type YearBookSheetProps = {
  sheet: BookSheet;
  density: BookDensity;
  recap: YearRecap;
  /** 그릴 폭 (dp) */
  width: number;
  /** 높이 (단위: 폭 360 기준) */
  height: number;
  /** 표지 바탕과 월 제목 색 */
  primary: string;
  theme: RecapTheme;
  together: boolean;
  /** '우리 둘의' / '나의' */
  owner: string;
  /** 사진이 모두 나왔거나 포기했을 때 한 번. missing: 못 불러온 사진 수 */
  onReady?: (missing: number) => void;
};

/** '한 해 전체 모으기'의 한 장. 화면의 미리보기와 내보내는 그림이 같은 것을 쓴다 */
export const YearBookSheet = memo(function YearBookSheet({
  sheet,
  density,
  recap,
  width,
  height,
  primary,
  theme,
  together,
  owner,
  onReady,
}: YearBookSheetProps) {
  const k = width / BOOK_WIDTH;
  const photoCount = sheet.lines.reduce(
    (sum, line) =>
      line.kind === 'items'
        ? sum + line.items.filter((it) => recordPhotos(it.done)[0]).length
        : sum,
    0
  );
  const settled = useRef(new Map<string, boolean>());
  const reported = useRef(false);
  const [gaveUp, setGaveUp] = useState(false);

  const report = () => {
    if (!onReady || reported.current) return;
    reported.current = true;
    const loaded = [...settled.current.values()].filter(Boolean).length;
    onReady(photoCount - loaded);
  };
  const settle = (id: string, ok: boolean) => {
    settled.current.set(id, ok);
    if (settled.current.size >= photoCount) report();
  };
  useEffect(() => {
    if (!onReady) return;
    if (photoCount === 0) {
      report();
      return;
    }
    const timer = setTimeout(() => setGaveUp(true), PHOTO_WAIT_MS);
    return () => clearTimeout(timer);
    // 한 장에 한 번만 (다음 장은 key로 새로 그린다)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // 기다리던 사진 자리가 그림으로 바뀐 뒤에 알린다
  useEffect(() => {
    if (gaveUp) report();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gaveUp]);

  const ctx: Ctx = { k, primary, settle, gaveUp };
  return (
    <View
      style={{
        width,
        height: height * k,
        backgroundColor: WHITE,
        overflow: 'hidden',
      }}
    >
      {sheet.cover ? (
        <Cover
          recap={recap}
          theme={theme}
          width={width}
          together={together}
          owner={owner}
          {...ctx}
        />
      ) : (
        <View style={{ height: BOOK_TOP * k }} />
      )}
      {sheet.lines.map((line) =>
        line.kind === 'month' ? (
          <View
            key={`m${line.month}`}
            style={{
              height: BOOK_MONTH_HEIGHT * k,
              paddingHorizontal: 20 * k,
              paddingBottom: 4 * k,
              flexDirection: 'row',
              alignItems: 'flex-end',
              gap: 5 * k,
            }}
          >
            <T size={15 * k} color={primary} weight="800">
              {`${line.month}월`}
            </T>
            <T size={11 * k} color={MUTED} weight="500">
              {`${line.count}개`}
            </T>
          </View>
        ) : (
          <View
            key={line.items[0].id}
            style={{
              height: BOOK_LINE_HEIGHT[density] * k,
              paddingHorizontal: 20 * k,
              paddingVertical: 4 * k,
              flexDirection: 'row',
              gap: 8 * k,
            }}
          >
            {line.items.map((item) => (
              <Entry key={item.id} item={item} density={density} {...ctx} />
            ))}
            {/* 홀수로 끝난 줄: 빈 칸을 남겨 폭을 맞춘다 */}
            {density === 'grid' && line.items.length === 1 ? (
              <View style={{ flex: 1 }} />
            ) : null}
          </View>
        )
      )}
      <View
        style={{
          marginTop: 'auto',
          height: BOOK_FOOTER * k,
          paddingHorizontal: 20 * k,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <T size={10 * k} color={MUTED} weight="500">
          {sheet.pages > 1 ? `${sheet.page} / ${sheet.pages}` : `${recap.year}`}
        </T>
        {/* 폭을 넉넉히 준다 (글자 폭에 딱 맞추면 안드로이드에서 끝 글자가 잘린다) */}
        <View style={{ flex: 1 }}>
          <T size={10 * k} color={MUTED} weight="600" align="right">
            DoIt2 · 두잇투
          </T>
        </View>
      </View>
    </View>
  );
});

type Ctx = {
  k: number;
  primary: string;
  settle: (id: string, ok: boolean) => void;
  gaveUp: boolean;
};

/** 한 해 요약 */
function Cover({
  recap,
  theme,
  width,
  together,
  owner,
  k,
  primary,
}: Ctx & {
  recap: YearRecap;
  theme: RecapTheme;
  width: number;
  together: boolean;
  owner: string;
}) {
  // 0이나 빈 칸은 보여 주지 않는다 (못 한 것이 아니라 해낸 것만)
  const tiles = (
    [
      ['탐방한 곳', `${recap.places}`],
      ['성공한 도전', `${recap.activities}`],
      ['기록한 날', `${recap.days}`],
      [
        '평균 별점',
        recap.averageRating > 0 ? recap.averageRating.toFixed(1) : '-',
      ],
    ] as [string, string][]
  ).filter(([, value]) => value !== '0' && value !== '-');
  // 하나둘뿐일 때 '가장 많이'는 어색해서 뺀다
  const facts =
    recap.total < 3
      ? []
      : [
          recap.topArea ? `자주 간 동네 ${recap.topArea.name}` : null,
          recap.topCategory ? `많이 한 것 ${recap.topCategory.label}` : null,
          recap.topMonth ? `바빴던 달 ${recap.topMonth.month}월` : null,
        ].filter((fact) => fact !== null);
  return (
    <View
      style={{
        height: (BOOK_COVER_HEIGHT - 8) * k,
        marginBottom: 8 * k,
        paddingHorizontal: 20 * k,
        paddingTop: 22 * k,
        paddingBottom: 16 * k,
        backgroundColor: primary,
        justifyContent: 'space-between',
      }}
    >
      <RecapArt theme={theme} width={width} />
      <View>
        <T size={13 * k} color={WHITE} weight="600" lines={1}>
          {`${owner} ${recap.year}년`}
        </T>
        <T size={27 * k} color={WHITE} weight="800" lines={1}>
          {`${recap.total}개를 ${together ? '함께 ' : ''}해냈어요`}
        </T>
      </View>
      <View style={{ flexDirection: 'row', gap: 6 * k }}>
        {tiles.map(([label, value]) => (
          <View
            key={label}
            style={{
              flex: 1,
              alignItems: 'center',
              borderRadius: 12 * k,
              paddingVertical: 8 * k,
              backgroundColor: 'rgba(255,255,255,0.2)',
            }}
          >
            <T size={19 * k} color={WHITE} weight="800">
              {value}
            </T>
            <T size={10 * k} color={WHITE} weight="500">
              {label}
            </T>
          </View>
        ))}
      </View>
      <T size={11 * k} color={WHITE} weight="500" lines={1}>
        {facts.length > 0
          ? facts.join('  ·  ')
          : together
            ? '함께라서 즐거웠어요'
            : '한 해 동안 잘 해냈어요'}
      </T>
    </View>
  );
}

/** 해낸 것 하나: 사진(없으면 분류 그림), 이름, 날짜, 별점 */
function Entry({
  item,
  density,
  ...ctx
}: Ctx & { item: BucketItem; density: BookDensity }) {
  const { k } = ctx;
  const done = item.done!;
  const photo = recordPhotos(done)[0];
  const date = dayjs(done.date).format(
    density === 'grid' ? 'M.D (dd)' : 'M월 D일 (dd)'
  );
  const big = density === 'single' || density === 'large';
  const meta = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 * k }}>
      <T size={(big ? 11.5 : 10) * k} color={MUTED} weight="500" lines={1}>
        {density === 'grid'
          ? date
          : `${date} · ${getCategory(item.category).label}`}
      </T>
      {done.rating > 0 ? (
        <View
          style={{ flexDirection: 'row', alignItems: 'center', gap: 2 * k }}
        >
          <Star
            size={(big ? 12 : 10) * k}
            color={STAR}
            fill={STAR}
            strokeWidth={2}
          />
          <T size={(big ? 11.5 : 10) * k} color={INK} weight="600">
            {`${done.rating}`}
          </T>
        </View>
      ) : null}
    </View>
  );

  if (density === 'single') {
    return (
      <View style={{ flex: 1, gap: 8 * k }}>
        <View style={{ flex: 1, borderRadius: 14 * k, overflow: 'hidden' }}>
          <Picture item={item} photo={photo} iconSize={56 * k} {...ctx} />
        </View>
        <View style={{ gap: 2 * k }}>
          <T size={18 * k} color={INK} weight="800" lines={1}>
            {item.title}
          </T>
          {done.review ? (
            <T size={12 * k} color={INK} weight="500" lines={1}>
              {`“${done.review}”`}
            </T>
          ) : null}
          {meta}
        </View>
      </View>
    );
  }

  const side = { large: 92, row: 52, grid: 46 }[density] * k;
  return (
    <View
      style={{
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: (density === 'grid' ? 7 : 11) * k,
        borderBottomWidth: density === 'row' ? 1 : 0,
        borderBottomColor: LINE,
      }}
    >
      <View
        style={{
          width: side,
          height: density === 'row' ? side - 6 * k : side,
          borderRadius: (big ? 14 : 9) * k,
          overflow: 'hidden',
        }}
      >
        <Picture item={item} photo={photo} iconSize={side * 0.45} {...ctx} />
      </View>
      <View style={{ flex: 1, gap: 2 * k }}>
        <T
          size={{ large: 16, row: 13.5, grid: 11 }[density] * k}
          color={INK}
          weight="700"
          lines={density === 'row' ? 1 : 2}
        >
          {item.title}
        </T>
        {big && done.review ? (
          <T size={11.5 * k} color={INK} weight="500" lines={1}>
            {`“${done.review}”`}
          </T>
        ) : null}
        {meta}
      </View>
    </View>
  );
}

/** 기록 사진. 없거나 못 불러왔으면 분류 색과 그림으로 채운다 */
function Picture({
  item,
  photo,
  iconSize,
  settle,
  gaveUp,
}: Ctx & {
  item: BucketItem;
  photo: RecordPhoto | undefined;
  iconSize: number;
}) {
  const { uri, failed } = usePhotoState(photo?.uri, photo?.path);
  const [broken, setBroken] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (photo && (failed || broken)) settle(item.id, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [failed, broken]);

  const tint = categoryTint(item.category, 'light');
  if (!photo || failed || broken || (gaveUp && !loaded)) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: tint.bg,
        }}
      >
        <CategoryIcon
          category={item.category}
          size={iconSize}
          color={tint.fg}
        />
      </View>
    );
  }
  return (
    <Image
      source={photoImageSource(uri)}
      style={{ flex: 1, backgroundColor: tint.bg }}
      contentFit="cover"
      transition={0}
      onDisplay={() => {
        setLoaded(true);
        settle(item.id, true);
      }}
      onError={() => setBroken(true)}
    />
  );
}

function T({
  children,
  size,
  color,
  weight,
  lines,
  align,
}: {
  children: string;
  size: number;
  color: string;
  weight: keyof typeof FONT_WEIGHTS;
  lines?: number;
  align?: 'right';
}) {
  return (
    <RNText
      // 폰의 글자 크기 설정과 상관없이 지면에 맞춘다
      allowFontScaling={false}
      numberOfLines={lines}
      style={{
        fontFamily: FONT_WEIGHTS[weight],
        fontSize: size,
        lineHeight: size * 1.3,
        color,
        textAlign: align,
      }}
    >
      {children}
    </RNText>
  );
}
