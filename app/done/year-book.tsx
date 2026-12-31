import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  PixelRatio,
  useWindowDimensions,
  View,
  type ViewInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, NavBar, ProgressBar, Text } from '@/components/atoms';
import { BottomBar } from '@/components/bucket/BottomBar';
import { EmptyState } from '@/components/bucket/EmptyState';
import { SyncEmpty, useListSync } from '@/components/bucket/SyncNotice';
import { YearBookSheet } from '@/components/bucket/YearBookSheet';
import { useTogether } from '@/hooks/useTogether';
import { useYearRecap } from '@/hooks/useYearRecap';
import {
  BOOK_PAGE_HEIGHT,
  BOOK_PIXEL_WIDTH,
  buildYearBook,
  sheetHeight,
  type BookSheet,
} from '@/lib/bucket/yearBook';
import { recapColor, recapTheme } from '@/lib/bucket/recapTheme';
import { showAlert } from '@/lib/dialog';
import {
  clearBookFiles,
  keepBookImage,
  saveToAlbum,
  shareBookFile,
  startBookPdf,
  takeSheet,
} from '@/lib/yearBookFiles';
import { trackStep } from '@/lib/steps';
import { useBucketStore } from '@/store/useBucketStore';
import { usePrimaryColor } from '@/store/useSettingsStore';
import { useSpace } from '@/store/useSpaceStore';

type Action = 'save' | 'share' | 'pdf';

/** 화면 뒤에서 그리고 있는 한 장 */
type Job = {
  id: number;
  sheet: BookSheet;
  height: number;
  ready: (missing: number) => void;
};

/**
 * 한 해 전체 모으기: 올해 해낸 것을 모두 요약·사진·별점과 함께 긴 이미지 한 장이나 PDF로 내보낸다.
 * 보이는 쪽들이 그대로 PDF가 되고, 이미지는 같은 내용을 쪽 없이 이어 붙인 모양이다.
 * 내보낼 때는 한 장씩만 뒤에서 그려 찍는다 (기록이 많아도 메모리에 한 장만 있게).
 * 사진과 만든 파일은 폰 밖으로 보내지 않는다 (공유는 사용자가 고른 곳으로만).
 */
export default function YearBookScreen() {
  const together = useTogether();
  const space = useSpace(useBucketStore((s) => s.spaceId));
  const sync = useListSync();
  const primary = usePrimaryColor();
  const { width } = useWindowDimensions();
  const { year: asked } = useLocalSearchParams<{ year?: string }>();
  const { year, recap } = useYearRecap(Number(asked) || null);
  const book = useMemo(() => (recap ? buildYearBook(recap) : null), [recap]);

  // 미리보기와 내보낸 그림이 같게, 화면을 여는 동안은 바꾸지 않는다
  const [now] = useState(() => new Date());
  const theme = recapTheme(year, now);

  const [busy, setBusy] = useState<Action | null>(null);
  const [progress, setProgress] = useState({ at: 0, of: 1 });
  const [job, setJob] = useState<Job | null>(null);
  const jobId = useRef(0);
  const sheetRef = useRef<ViewInstance | null>(null);
  // 화면을 나가면 다음 장부터 그만둔다
  const left = useRef(false);
  const cancel = useRef<(() => void) | null>(null);
  useEffect(() => {
    left.current = false;
    return () => {
      left.current = true;
      cancel.current?.();
    };
  }, []);

  if (!recap || !year || !book) {
    return (
      <SafeAreaView edges={['top']} className="flex-1 bg-background">
        <NavBar title="한 해 전체 모으기" />
        {sync.kind !== 'ok' ? (
          <SyncEmpty sync={sync} />
        ) : (
          <EmptyState
            title="아직 돌아볼 기록이 없어요"
            description="해낸 기록이 생기면 한 해를 모아 드려요."
          />
        )}
      </SafeAreaView>
    );
  }

  const owner = space && !space.is_personal ? `${space.name}의` : '나의';
  const common = {
    density: book.density,
    recap,
    primary: recapColor(theme, primary),
    theme,
    together,
    owner,
  };

  /** 한 장을 뒤에서 그리고, 사진이 다 나오면 찍는다 */
  const draw = async (
    sheet: BookSheet,
    height: number,
    format: 'png' | 'jpg'
  ) => {
    const missing = await new Promise<number>((resolve, reject) => {
      if (left.current) {
        reject(new Error('left'));
        return;
      }
      cancel.current = () => reject(new Error('left'));
      jobId.current += 1;
      setJob({ id: jobId.current, sheet, height, ready: resolve });
    });
    const uri = await takeSheet(sheetRef, format);
    return { uri, missing };
  };

  const run = async (action: Action) => {
    if (busy) return;
    setBusy(action);
    const sheets = action === 'pdf' ? book.pages : book.images;
    setProgress({ at: 0, of: sheets.length });
    let missing = 0;
    try {
      clearBookFiles();
      const files: string[] = [];
      const pdf = action === 'pdf' ? startBookPdf(year) : null;
      try {
        for (const [i, sheet] of sheets.entries()) {
          const shot = await draw(
            sheet,
            pdf ? BOOK_PAGE_HEIGHT : sheetHeight(sheet, book.density),
            pdf ? 'jpg' : 'png'
          );
          missing += shot.missing;
          if (pdf) await pdf.add(shot.uri);
          else
            files.push(await keepBookImage(shot.uri, year, i, sheets.length));
          setProgress({ at: i + 1, of: sheets.length });
        }
        if (pdf) files.push(await pdf.finish());
      } finally {
        pdf?.close();
      }
      setJob(null);
      if (left.current) return;
      const note =
        missing > 0
          ? `사진 ${missing}장은 불러오지 못해 그림으로 대신했어요. 인터넷 연결을 확인하고 다시 해 보세요.`
          : undefined;
      if (action === 'save') {
        const saved = await saveToAlbum(files);
        if (!saved) {
          showAlert(
            '사진 저장 권한이 필요해요',
            '휴대폰 설정에서 DoIt2의 사진 권한을 허용해주세요.'
          );
          return;
        }
        trackStep('recap_export', 'book_save');
        showAlert(
          files.length > 1
            ? `이미지 ${files.length}장을 앨범에 저장했어요`
            : '사진 앨범에 저장했어요',
          note
        );
      } else {
        await shareBookFile(files[0], year);
        trackStep('recap_export', `book_${action}`);
        // 공유 창과 겹치지 않게 닫힌 뒤에 알린다
        if (note && !left.current) showAlert('사진이 조금 빠졌어요', note);
      }
    } catch (e) {
      if (left.current) return;
      console.warn('[year-book]', action, e);
      trackStep('recap_export_failed', `book_${action}`);
      showAlert(
        action === 'save' ? '저장하지 못했어요' : '만들지 못했어요',
        '잠시 뒤에 다시 해보세요.'
      );
    } finally {
      setJob(null);
      setBusy(null);
    }
  };

  const pageWidth = Math.min(width - 40, 480);
  const sheetWidth = BOOK_PIXEL_WIDTH / PixelRatio.get();

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-background">
      {/* 내보낼 한 장은 화면 뒤에 그린다 (투명하게 하면 찍힌 그림도 투명해진다) */}
      {job ? (
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ position: 'absolute', left: 0, top: 0 }}
        >
          <View ref={sheetRef} collapsable={false}>
            <YearBookSheet
              key={job.id}
              {...common}
              sheet={job.sheet}
              height={job.height}
              width={sheetWidth}
              onReady={job.ready}
            />
          </View>
        </View>
      ) : null}
      <View className="flex-1 bg-background">
        <NavBar title={`${year}년 전체 모으기`} />
        {busy ? (
          <View className="flex-1 items-center justify-center gap-4 px-10">
            <ActivityIndicator />
            <Text weight="600">
              {busy === 'pdf'
                ? `PDF를 만들고 있어요 (${progress.at}/${progress.of}쪽)`
                : '이미지를 만들고 있어요'}
            </Text>
            <View className="w-full">
              <ProgressBar value={(progress.at / progress.of) * 100} />
            </View>
            <Text variant="muted" size={12} className="text-center">
              사진을 하나씩 불러와 담고 있어요. 이 화면을 열어 두세요.
            </Text>
          </View>
        ) : (
          <FlatList
            showsVerticalScrollIndicator={false}
            data={book.pages}
            keyExtractor={(sheet) => `${sheet.page}`}
            contentContainerClassName="items-center gap-4 px-5 pb-6 pt-1"
            initialNumToRender={2}
            windowSize={3}
            ListHeaderComponent={
              <Text variant="muted" size={13} className="text-center">
                {`해낸 것 ${recap.total}개를 모두 담았어요. PDF는 ${book.pages.length}쪽이에요.`}
                {book.images.length > 1
                  ? `\n기록이 많아서 이미지는 ${book.images.length}장으로 나눠 저장해요.`
                  : ''}
              </Text>
            }
            renderItem={({ item: sheet }) => (
              <View
                className="overflow-hidden rounded-xl border border-border"
                style={{ width: pageWidth }}
              >
                <YearBookSheet
                  {...common}
                  sheet={sheet}
                  height={BOOK_PAGE_HEIGHT}
                  width={pageWidth - 2}
                />
              </View>
            )}
          />
        )}
        <BottomBar>
          <View className="gap-2">
            <View className="flex-row gap-2">
              <Button
                label="이미지 앨범에 저장"
                variant="outline"
                disabled={busy !== null}
                onPress={() => void run('save')}
                className="flex-1"
              />
              {/* 공유 창에는 파일을 하나만 넘길 수 있어서, 여러 장이면 앨범에 저장해서 보낸다 */}
              {book.images.length === 1 ? (
                <Button
                  label="이미지 공유"
                  variant="outline"
                  disabled={busy !== null}
                  onPress={() => void run('share')}
                  className="flex-1"
                />
              ) : null}
            </View>
            <Button
              label="PDF로 내보내기"
              disabled={busy !== null}
              onPress={() => void run('pdf')}
            />
          </View>
        </BottomBar>
      </View>
    </SafeAreaView>
  );
}
