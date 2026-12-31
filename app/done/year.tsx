import { BookHeart } from 'lucide-react-native';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  useWindowDimensions,
  View,
  type ViewInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Icon, NavBar, Text } from '@/components/atoms';
import { BottomBar } from '@/components/bucket/BottomBar';
import { SETTLE_MS } from '@/components/bucket/report/Motion';
import {
  ReportCard,
  reportCardColor,
} from '@/components/bucket/report/ReportCards';
import { RecapPresent } from '@/components/christmas/RecapPresent';
import { EmptyState } from '@/components/bucket/EmptyState';
import { YearPicker } from '@/components/bucket/YearPicker';
import { SyncEmpty, useListSync } from '@/components/bucket/SyncNotice';
import { useTogether } from '@/hooks/useTogether';
import { useYearReport } from '@/hooks/useYearReport';
import { recapColor, recapTheme } from '@/lib/bucket/recapTheme';
import { showAlert } from '@/lib/dialog';
import { trackStep } from '@/lib/steps';
import { usePrimaryColor } from '@/store/useSettingsStore';

const LINE = '#EEF0F3';

/** 선물 상자는 앱을 켜 둔 동안 한 번만 연다 (다시 들어오면 바로 카드) */
let presentOpened = false;

/** 올해의 우리. 기록이 있는 해가 여럿이면 위에서 해를 고른다 */
export default function YearRecapScreen() {
  const [picked, setPicked] = useState<number | null>(null);
  // 해를 바꾸면 첫 장부터 새로 본다
  return <YearRecap key={picked} picked={picked} onPick={setPicked} />;
}

type YearRecapProps = {
  /** 고른 해 (아직 안 골랐으면 null) */
  picked: number | null;
  onPick: (year: number) => void;
};

/**
 * 한 해를 리포트 몇 장으로 넘겨 본다. 장마다 판정 한 줄과 우리 사진.
 * 지금 보고 있는 장을 이미지로 저장하거나 공유할 수 있다.
 */
function YearRecap({ picked, onPick }: YearRecapProps) {
  const together = useTogether();
  const sync = useListSync();
  const primary = usePrimaryColor();
  const { width } = useWindowDimensions();
  const { year, years, recap, report, people, spaceName } =
    useYearReport(picked);

  // 카드를 넘겨 보는 동안 날이 바뀌어도 그대로 둔다
  const [now] = useState(() => new Date());
  const theme = recapTheme(year, now);
  const color = recapColor(theme, primary);
  const [opened, setOpened] = useState(presentOpened);
  const hasRecap = recap !== null;
  useEffect(() => {
    if (hasRecap) trackStep('recap_open', theme);
  }, [hasRecap, theme]);

  const cards = useMemo(() => report?.cards ?? [], [report]);

  const [page, setPage] = useState(0);
  // 한 번 본 장은 다시 움직이지 않는다
  const [seen, setSeen] = useState<Set<number>>(() => new Set([0]));
  // 장이 움직이는 동안에는 저장·공유를 막는다 (덜 그려진 모습이 저장되지 않게)
  const [settled, setSettled] = useState<Set<number>>(() => new Set());
  const settling = !settled.has(page);
  useEffect(() => {
    if (!report) return;
    const t = setTimeout(
      () =>
        setSettled((prev) => (prev.has(page) ? prev : new Set(prev).add(page))),
      SETTLE_MS
    );
    return () => clearTimeout(t);
  }, [page, report]);
  // 스크롤 위치로 몇 번째 장인지 (웹에서는 보이는 장 알림이 오지 않는다)
  const onPage = useCallback((at: number) => {
    setPage((prev) => (prev === at ? prev : at));
    setSeen((prev) => (prev.has(at) ? prev : new Set(prev).add(at)));
  }, []);
  const cardRefs = useRef<(ViewInstance | null)[]>([]);
  const [busy, setBusy] = useState<'share' | 'save' | null>(null);

  // 카드 크기: 화면 폭에 맞추고, 너무 길면 카드 자리의 높이에 맞춘다.
  // 자리를 잰 뒤에 그린다 (그린 뒤에 커지면 사진이 처음 폭에 머물러 한쪽이 빈다)
  const [room, setRoom] = useState(0);
  const cardWidth = Math.min(width - 40, (room - 16) / 1.4);
  const cardHeight = Math.round(cardWidth * 1.4);

  if (!recap || !year) {
    return (
      <SafeAreaView edges={['top']} className="flex-1 bg-background">
        <NavBar title="올해의 우리" />
        {sync.kind !== 'ok' ? (
          <SyncEmpty sync={sync} />
        ) : (
          <EmptyState
            title="아직 돌아볼 기록이 없어요"
            description={`${together ? '함께 ' : ''}해낸 기록이 생기면 한 해를 돌아볼 수 있어요.`}
          />
        )}
      </SafeAreaView>
    );
  }

  if (theme === 'xmas' && !opened) {
    return (
      <SafeAreaView edges={['top', 'bottom']} className="flex-1 bg-background">
        <NavBar title={`${year}년 돌아보기`} />
        <YearPicker years={years} year={year} onPick={onPick} />
        <RecapPresent
          year={year}
          together={together}
          onOpen={() => {
            presentOpened = true;
            setOpened(true);
          }}
        />
      </SafeAreaView>
    );
  }

  if (!report || !people) {
    return (
      <SafeAreaView edges={['top']} className="flex-1 bg-background">
        <NavBar title={`${year}년 돌아보기`} />
        <YearPicker years={years} year={year} onPick={onPick} />
        <View className="flex-1 items-center justify-center gap-3">
          <ActivityIndicator />
          <Text variant="muted" size={14}>
            한 해를 모으는 중…
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  /** 지금 카드를 PNG로 (네이티브 부품이 없는 예전 앱에서 멈추지 않게 쓸 때만 불러온다) */
  const capture = async () => {
    const { captureRef } = await import('react-native-view-shot');
    return captureRef(cardRefs.current[page]!, {
      format: 'png',
      quality: 1,
      width: Math.round(cardWidth * 3),
      height: Math.round(cardHeight * 3),
    });
  };

  const share = async () => {
    if (!cardRefs.current[page]) return;
    setBusy('share');
    try {
      const [uri, Sharing] = await Promise.all([
        capture(),
        import('expo-sharing'),
      ]);
      await Sharing.shareAsync(uri, {
        mimeType: 'image/png',
        dialogTitle: `${year}년 돌아보기 공유하기`,
      });
      trackStep('recap_export', 'card_share');
    } catch (e) {
      console.warn('[year-recap]', e);
      trackStep('recap_export_failed', 'card_share');
      showAlert('공유하지 못했어요', '잠시 뒤에 다시 해보세요.');
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    if (!cardRefs.current[page]) return;
    setBusy('save');
    try {
      const MediaLibrary = await import('expo-media-library');
      const { granted } = await MediaLibrary.requestPermissionsAsync(true);
      if (!granted) {
        showAlert(
          '사진 저장 권한이 필요해요',
          '휴대폰 설정에서 DoIt2의 사진 권한을 허용해주세요.'
        );
        return;
      }
      await MediaLibrary.Asset.create(await capture());
      trackStep('recap_export', 'card_save');
      showAlert('사진 앨범에 저장했어요');
    } catch (e) {
      console.warn('[year-recap] save', e);
      trackStep('recap_export_failed', 'card_save');
      showAlert('저장하지 못했어요', '잠시 뒤에 다시 해보세요.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-background">
      <NavBar title={`${year}년 돌아보기`} />
      <YearPicker years={years} year={year} onPick={onPick} />
      <View className="flex-1 justify-center pb-3">
        <FlatList
          onLayout={(e) => setRoom(e.nativeEvent.layout.height)}
          data={room > 0 ? cards : []}
          keyExtractor={(key) => key}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={32}
          onScroll={(e) =>
            onPage(Math.round(e.nativeEvent.contentOffset.x / width))
          }
          renderItem={({ item: key, index }) => (
            <View style={{ width }} className="items-center justify-center">
              <View
                ref={(ref) => {
                  cardRefs.current[index] = ref;
                }}
                collapsable={false}
                style={{
                  width: cardWidth,
                  height: cardHeight,
                  borderRadius: 28,
                  overflow: 'hidden',
                  backgroundColor: reportCardColor(key, report, color),
                  borderWidth:
                    reportCardColor(key, report, color) === '#FFFFFF' ? 1 : 0,
                  borderColor: LINE,
                }}
              >
                <ReportCard
                  cardKey={key}
                  report={report}
                  people={people}
                  spaceName={spaceName}
                  primary={color}
                  width={cardWidth}
                  height={cardHeight}
                  active={seen.has(index)}
                />
              </View>
            </View>
          )}
        />
        {/* 몇 번째 카드인지 */}
        <View className="flex-row justify-center gap-1.5 pt-4">
          {cards.map((key, i) => (
            <View
              key={key}
              className={i === page ? 'bg-primary' : 'bg-muted'}
              style={{ width: i === page ? 18 : 6, height: 6, borderRadius: 3 }}
            />
          ))}
        </View>
        <Text variant="muted" size={12} className="pt-3 text-center">
          옆으로 넘겨 보고, 마음에 드는 장을 저장하거나 공유해요
        </Text>
        {/* 카드 한 장이 아니라 해낸 것 전부를 한 번에 */}
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            router.push({ pathname: '/done/year-book', params: { year } })
          }
          className="mt-3 flex-row items-center gap-1.5 self-center rounded-full px-4 py-2.5 bg-accent active:opacity-70"
        >
          <Icon as={BookHeart} size={16} className="text-primary" />
          <Text size={14} weight="600" className="text-primary">
            {`해낸 것 ${recap.total}개 모두 이미지·PDF로 ›`}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() =>
            router.push({ pathname: '/done/share-web', params: { year } })
          }
          className="self-center pt-3 active:opacity-60"
        >
          <Text size={13} weight="600" className="text-primary">
            웹 링크로 공유하기 ›
          </Text>
        </Pressable>
      </View>
      <BottomBar>
        <View className="flex-row gap-2">
          <Button
            label={busy === 'save' ? '저장하는 중…' : '앨범에 저장'}
            variant="outline"
            disabled={busy !== null || settling}
            onPress={() => void save()}
            className="flex-1"
          />
          <Button
            label={busy === 'share' ? '만드는 중…' : '이 장 공유하기'}
            disabled={busy !== null || settling}
            onPress={() => void share()}
            className="flex-1"
          />
        </View>
      </BottomBar>
    </SafeAreaView>
  );
}
