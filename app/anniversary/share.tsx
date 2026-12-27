import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ScrollView,
  useWindowDimensions,
  View,
  type ViewInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, NavBar, Text } from '@/components/atoms';
import {
  AnniversaryShareCard,
  shareCardColor,
  type ShareCardKey,
} from '@/components/anniversary/ShareCards';
import { BottomBar } from '@/components/bucket/BottomBar';
import { EmptyState } from '@/components/bucket/EmptyState';
import { SETTLE_MS } from '@/components/bucket/report/Motion';
import { journeyStops, sharePhotos } from '@/lib/anniversary/shareCard';
import { todayKey } from '@/lib/date';
import { showAlert } from '@/lib/dialog';
import { trackStep } from '@/lib/steps';
import {
  anniversaryKey,
  useAnniversaryStore,
} from '@/store/useAnniversaryStore';
import { LOCAL_KEY, useBucketStore } from '@/store/useBucketStore';
import { useSpace } from '@/store/useSpaceStore';

/** 카드 비율 (인스타 피드와 같은 4:5) */
const RATIO = 5 / 4;

/** 기념일 자랑 카드: 'D-13', '함께한 지 987일'을 이미지로 저장·공유 */
export default function ShareAnniversaryScreen() {
  const params = useLocalSearchParams<{ id?: string; space?: string }>();
  const currentSpace = useBucketStore((s) => s.spaceId);
  const items = useBucketStore((s) => s.items);
  const spaceId = params.space
    ? params.space === LOCAL_KEY
      ? null
      : params.space
    : currentSpace;
  const anniversary = useAnniversaryStore((s) =>
    s.bySpace[anniversaryKey(spaceId)]?.find((a) => a.id === params.id)
  );
  const space = useSpace(spaceId);
  const today = todayKey();
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(width - 40, 360);
  const cardHeight = Math.round(cardWidth * RATIO);
  const cardRefs = useRef<(ViewInstance | null)[]>([]);
  const [busy, setBusy] = useState<'save' | 'share' | null>(null);
  // 이 공간 것일 때만 그 공간의 기록 사진을 쓴다
  const own = !!anniversary && spaceId === currentSpace;
  const photos = useMemo(
    () => (anniversary && own ? sharePhotos(anniversary, items, today) : []),
    [anniversary, own, items, today]
  );
  const stops = useMemo(
    () => (anniversary && own ? journeyStops(anniversary, items, today) : []),
    [anniversary, own, items, today]
  );
  // 지난 기념일 기록이 두 번 이상이면 여정 카드를 두 번째 장으로
  const cards: ShareCardKey[] = stops.length ? ['cover', 'journey'] : ['cover'];

  const [page, setPage] = useState(0);
  // 한 번 본 장은 다시 움직이지 않는다
  const [seen, setSeen] = useState<Set<number>>(() => new Set([0]));
  // 장이 움직이는 동안에는 저장·공유를 막는다 (덜 그려진 모습이 저장되지 않게)
  const [settled, setSettled] = useState<Set<number>>(() => new Set());
  const settling = !settled.has(page);
  useEffect(() => {
    const t = setTimeout(
      () =>
        setSettled((prev) => (prev.has(page) ? prev : new Set(prev).add(page))),
      SETTLE_MS
    );
    return () => clearTimeout(t);
  }, [page]);
  const onPage = useCallback((at: number) => {
    setPage((prev) => (prev === at ? prev : at));
    setSeen((prev) => (prev.has(at) ? prev : new Set(prev).add(at)));
  }, []);

  if (!anniversary) {
    return (
      <SafeAreaView edges={['top']} className="flex-1 bg-background">
        <NavBar title="자랑 카드" />
        <EmptyState
          title="기념일을 찾지 못했어요"
          description="지워졌거나 다른 공간의 기념일이에요."
        />
      </SafeAreaView>
    );
  }

  /** 카드를 PNG로 (네이티브 부품이 없는 예전 앱에서 멈추지 않게 쓸 때만 불러온다) */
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
    setBusy('share');
    try {
      const [uri, Sharing] = await Promise.all([
        capture(),
        import('expo-sharing'),
      ]);
      await Sharing.shareAsync(uri, {
        mimeType: 'image/png',
        dialogTitle: `${anniversary.title} 자랑하기`,
      });
      trackStep('anniversary_share', `share_${cards[page]}`);
    } catch (e) {
      console.warn('[anniversary-share]', e);
      showAlert('공유하지 못했어요', '잠시 뒤에 다시 해보세요.');
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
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
      trackStep('anniversary_share', `save_${cards[page]}`);
      showAlert('사진 앨범에 저장했어요');
    } catch (e) {
      console.warn('[anniversary-share] save', e);
      showAlert('저장하지 못했어요', '잠시 뒤에 다시 해보세요.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-background">
      <NavBar title="자랑 카드" />
      <View className="flex-1 justify-center">
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={32}
          scrollEnabled={cards.length > 1}
          onScroll={(e) =>
            onPage(Math.round(e.nativeEvent.contentOffset.x / width))
          }
          style={{ flexGrow: 0 }}
        >
          {cards.map((key, index) => (
            <View key={key} style={{ width }} className="items-center">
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
                  backgroundColor: shareCardColor(key, anniversary.kind),
                }}
              >
                <AnniversaryShareCard
                  cardKey={key}
                  anniversary={anniversary}
                  today={today}
                  photos={photos}
                  stops={stops}
                  spaceName={space?.name ?? null}
                  width={cardWidth}
                  height={cardHeight}
                  active={seen.has(index)}
                />
              </View>
            </View>
          ))}
        </ScrollView>
        {cards.length > 1 ? (
          <View className="flex-row justify-center gap-1.5 pt-4">
            {cards.map((key, i) => (
              <View
                key={key}
                className={i === page ? 'bg-primary' : 'bg-muted'}
                style={{
                  width: i === page ? 18 : 6,
                  height: 6,
                  borderRadius: 3,
                }}
              />
            ))}
          </View>
        ) : null}
        <Text variant="muted" size={13} className="mt-3 px-5 text-center">
          {cards.length > 1
            ? '옆으로 넘겨 우리의 여정도 봐요'
            : photos.length
              ? '지난 기록 사진을 깔았어요'
              : '기록에 사진을 남기면 카드에 깔려요'}
        </Text>
      </View>
      <BottomBar>
        <View className="flex-row gap-2">
          <View className="flex-1">
            <Button
              label={busy === 'save' ? '저장하는 중…' : '앨범에 저장'}
              variant="outline"
              disabled={busy !== null || settling}
              onPress={() => void save()}
            />
          </View>
          <View className="flex-1">
            <Button
              label={busy === 'share' ? '여는 중…' : '이 장 공유하기'}
              disabled={busy !== null || settling}
              onPress={() => void share()}
            />
          </View>
        </View>
      </BottomBar>
    </SafeAreaView>
  );
}
