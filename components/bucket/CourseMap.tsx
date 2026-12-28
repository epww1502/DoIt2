import { useEffect, useMemo, useRef } from 'react';
import { WebView } from 'react-native-webview';

import { MapError, MapLoading, useMapLoad } from '@/components/bucket/MapLoad';
import { courseOrderScript, kakaoCourseHtml } from '@/lib/kakaoCourseHtml';
import { KAKAO_MAP_BASE_URL } from '@/lib/kakaoMapHtml';
import { usePrimaryColor } from '@/store/useSettingsStore';

const KAKAO_JS_KEY = process.env.EXPO_PUBLIC_KAKAO_JS_KEY ?? '';
export const hasCourseMap = !!KAKAO_JS_KEY;
const MapWebView = WebView<object>;

type Point = { latitude: number; longitude: number };

type CourseMapProps = {
  points: Point[];
  /** 번호를 매겨 이을 순서 (points의 자리). 없으면 모두 차례대로. 빠진 곳은 빈 핀으로 */
  order?: number[];
  /** 지도 아래를 가리는 목록 높이 (px) */
  bottomPadding: number;
  onSelect: (index: number) => void;
};

/** 번호 핀과 선으로 잇는 지도 (코스 보기, 하루에 묶기) */
export function CourseMap({
  points,
  order,
  bottomPadding,
  onSelect,
}: CourseMapProps) {
  const primary = usePrimaryColor();
  const map = useMapLoad();
  const web = useRef<WebView>(null);

  // 위치가 바뀔 때만 지도를 새로 그린다 (고른 것만 바뀌면 핀만 다시 매긴다)
  const pointsKey = JSON.stringify(
    points.map((p) => [p.latitude, p.longitude])
  );
  const html = useMemo(
    () =>
      kakaoCourseHtml({
        jsKey: KAKAO_JS_KEY,
        stops: points.map(({ latitude, longitude }) => ({
          latitude,
          longitude,
        })),
        color: primary,
        bottomPadding,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pointsKey, primary, bottomPadding]
  );

  const script = courseOrderScript(order ?? points.map((_, i) => i));
  const { ready } = map;
  useEffect(() => {
    if (ready) web.current?.injectJavaScript(script);
  }, [ready, script]);

  if (map.failed) return <MapError onRetry={map.retry} />;
  return (
    <>
      <MapWebView
        ref={web}
        key={`${map.key}-${pointsKey}`}
        source={{ html, baseUrl: KAKAO_MAP_BASE_URL }}
        originWhitelist={['*']}
        onMessage={(e) => {
          let message: { type: string; index?: number };
          try {
            message = JSON.parse(e.nativeEvent.data);
          } catch {
            return;
          }
          if (message.type === 'ready') map.onReady();
          else if (message.type === 'error') map.fail();
          else if (message.type === 'select' && message.index !== undefined) {
            onSelect(message.index);
          }
        }}
        onError={map.fail}
        overScrollMode="never"
        bounces={false}
        style={{ flex: 1 }}
      />
      {!ready ? <MapLoading /> : null}
    </>
  );
}
