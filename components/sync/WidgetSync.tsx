import dayjs from 'dayjs';
import { requireOptionalNativeModule } from 'expo';
import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';

import { todayKey } from '@/lib/date';
import {
  ddayProps,
  memoryProps,
  nextProps,
  pickProps,
  togetherProps,
  widgetDays,
} from '@/lib/widgets/data';
import {
  anniversaryKey,
  useAnniversaryStore,
} from '@/store/useAnniversaryStore';
import { useBucketStore, useBucketStoreHydrated } from '@/store/useBucketStore';

/** 담은 것이 연달아 바뀔 때 위젯을 한 번만 고치려고 기다리는 시간 */
const WAIT_MS = 1500;

/** 이 빌드에 위젯 모듈이 있는지 */
function widgetsAvailable() {
  return requireOptionalNativeModule('ExpoWidgets') !== null;
}

/**
 * 화면 없이, 지금 보고 있는 목록으로 홈 화면 위젯의 내용을 고쳐 두는 컴포넌트 (루트 레이아웃에 한 번, 새 빌드부터).
 * - 추억·D-day는 날짜가 바뀌면 내용이 달라져서 며칠 치를 미리 넘긴다 (앱을 안 켜도 맞게 보이게).
 *   아이폰은 폰이 날짜에 맞춰 바꿔 주고, 안드로이드는 위젯이 다시 그려질 때 오늘 것을 고른다
 * - 뽑기 후보는 안 한 것이 달라졌을 때만 다시 섞는다 (그대로면 위젯에서 넘겨 본 자리를 지킨다)
 */
export function WidgetSync() {
  const hydrated = useBucketStoreHydrated();
  const items = useBucketStore((s) => s.items);
  // 위젯은 지금 보고 있는 목록을 보여주니 기념일도 그 공간 것만
  const spaceId = useBucketStore((s) => s.spaceId);
  const list = useAnniversaryStore((s) => s.bySpace[anniversaryKey(spaceId)]);
  /** 마지막으로 뽑기 후보를 넘겼을 때의 '안 한 것' 목록 */
  const pickKey = useRef<string | null>(null);

  useEffect(() => {
    if (!hydrated || !widgetsAvailable()) return;

    const sync = () => {
      try {
        const today = todayKey();
        const days = widgetDays(today);
        const anniversaries = {
          list: list ?? [],
          space: anniversaryKey(spaceId),
        };
        // 위젯 모듈이 없는 빌드에서 불러오지 않게, 쓸 때만 불러온다. 화면 부품이 달라서 폰마다 파일이 다르다
        if (Platform.OS === 'ios') {
          const ios =
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            require('@/widgets/ios') as typeof import('@/widgets/ios');
          // 아이폰: 날짜마다 보여줄 값을 미리 넘겨 두면 폰이 그 날짜에 바꿔 준다
          const at = (day: string) => dayjs(day).startOf('day').toDate();
          ios.memoryWidget.updateTimeline(
            days.map((day) => ({
              date: at(day),
              props: memoryProps(items, day),
            }))
          );
          ios.ddayWidget.updateTimeline(
            days.map((day) => ({
              date: at(day),
              props: ddayProps(items, day, anniversaries),
            }))
          );
          ios.togetherWidget.updateTimeline(
            days.map((day) => ({
              date: at(day),
              props: togetherProps(day, anniversaries),
            }))
          );
          ios.nextWidget.updateSnapshot(nextProps(items, today, anniversaries));
        } else {
          const android =
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            require('@/widgets/android') as typeof import('@/widgets/android');
          // 안드로이드: 날짜마다의 값을 한꺼번에 넘기고, 위젯이 그려질 때 오늘 것을 고른다
          android.memoryWidget.updateSnapshot({
            days: Object.fromEntries(
              days.map((day) => [day, memoryProps(items, day)])
            ),
          });
          android.ddayWidget.updateSnapshot({
            days: Object.fromEntries(
              days.map((day) => [day, ddayProps(items, day, anniversaries)])
            ),
          });
          android.togetherWidget.updateSnapshot({
            days: Object.fromEntries(
              days.map((day) => [day, togetherProps(day, anniversaries)])
            ),
          });
          android.nextWidget.updateSnapshot(
            nextProps(items, today, anniversaries)
          );
        }

        const key = items
          .filter((it) => !it.done)
          .map((it) => it.id)
          .sort()
          .join(',');
        if (key !== pickKey.current) {
          pickKey.current = key;
          const { pickWidget } =
            Platform.OS === 'ios'
              ? // eslint-disable-next-line @typescript-eslint/no-require-imports
                (require('@/widgets/ios') as typeof import('@/widgets/ios'))
              : // eslint-disable-next-line @typescript-eslint/no-require-imports
                (require('@/widgets/android') as typeof import('@/widgets/android'));
          pickWidget.updateSnapshot(pickProps(items, today));
        }
      } catch {
        // 위젯은 없어도 되는 기능이라 실패해도 그냥 둔다
      }
    };

    const timer = setTimeout(sync, WAIT_MS);
    // 앱으로 돌아오면 날짜가 바뀌었을 수 있어서 다시 맞춘다
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [hydrated, items, list, spaceId]);

  return null;
}
