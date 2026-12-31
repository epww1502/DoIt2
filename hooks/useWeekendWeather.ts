import { useEffect, useMemo, useState } from 'react';

import type { BucketItem } from '@/lib/bucket/types';
import type { Weekend } from '@/lib/bucket/weekend';
import { fetchForecast, type DayWeather } from '@/lib/forecast';

/** 항목 id → 그 장소의 주말 날씨. 장소가 없거나 아직 못 받았으면 없다 */
export function useWeekendWeather(items: BucketItem[], weekend: Weekend) {
  const [weather, setWeather] = useState<Record<string, DayWeather[]>>({});
  const from = weekend.days[0];
  const to = weekend.sunday;
  const spots = useMemo(
    () =>
      items.flatMap(({ id, place }) =>
        place ? [{ id, lat: place.latitude, lng: place.longitude }] : []
      ),
    [items]
  );

  useEffect(() => {
    if (!from) return;
    let alive = true;
    for (const { id, lat, lng } of spots) {
      fetchForecast(lat, lng, from, to)
        .then((days) => {
          if (alive) setWeather((prev) => ({ ...prev, [id]: days }));
        })
        // 날씨는 덤이라 못 받으면 그냥 안 보여준다
        .catch(() => {});
    }
    return () => {
      alive = false;
    };
  }, [spots, from, to]);

  return weather;
}
