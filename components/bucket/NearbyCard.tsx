import { router } from 'expo-router';
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  MapPin,
  Route,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/atoms';
import { ItemIcon } from '@/components/bucket/ItemIcon';
import { nearbyItems, walkBetween } from '@/lib/bucket/nearby';
import type { BucketItem } from '@/lib/bucket/types';
import { todayKey } from '@/lib/date';
import { useBucketStore } from '@/store/useBucketStore';

/** 카드에는 가까운 몇 곳만. 나머지는 '하루에 묶기'에서 다 보인다 */
const MAX_ROWS = 3;

/**
 * 항목 화면: 걸어갈 만한 곳에 담아 둔 것 (없으면 보이지 않는다).
 * 화면을 많이 차지하지 않게 한 줄로 접어 두고, 누르면 펼친다
 */
export function NearbyCard({ item }: { item: BucketItem }) {
  const items = useBucketStore((s) => s.items);
  const near = useMemo(
    () => (item.done ? [] : nearbyItems(item, items, todayKey())),
    [item, items]
  );
  const [open, setOpen] = useState(false);
  if (near.length === 0) return null;
  return (
    <View className="gap-1 rounded-2xl border border-border bg-card p-4">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`근처에 담아 둔 곳 ${near.length}개, ${open ? '접기' : '펼치기'}`}
        onPress={() => setOpen(!open)}
        hitSlop={12}
        className="flex-row items-center gap-3 active:opacity-70"
      >
        <Icon as={MapPin} size={18} className="text-primary" />
        <Text weight="600" size={15} className="flex-1">
          근처에 담아 둔 곳
        </Text>
        <Text weight="700" size={15} className="text-primary">
          {near.length}
        </Text>
        <Icon
          as={open ? ChevronUp : ChevronDown}
          size={18}
          className="text-muted-foreground"
        />
      </Pressable>
      {open ? (
        <>
          {near.slice(0, MAX_ROWS).map((it) => (
            <Pressable
              key={it.id}
              accessibilityRole="button"
              onPress={() =>
                router.push({ pathname: '/item/[id]', params: { id: it.id } })
              }
              className="flex-row items-center gap-3 py-2 active:opacity-60"
            >
              <ItemIcon item={it} size={40} bare />
              <View className="flex-1 gap-0.5">
                <Text weight="600" size={15} numberOfLines={1}>
                  {it.title}
                </Text>
                <Text variant="muted" size={12}>
                  걸어서 {walkBetween(item, it)}분쯤
                </Text>
              </View>
              <Icon
                as={ChevronRight}
                size={16}
                className="text-muted-foreground"
              />
            </Pressable>
          ))}
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              router.push({ pathname: '/item/nearby', params: { id: item.id } })
            }
            className="mt-1 h-11 flex-row items-center justify-center gap-2 rounded-full bg-accent active:opacity-70"
          >
            <Icon as={Route} size={16} className="text-primary" />
            <Text weight="600" size={14}>
              하루에 묶기
            </Text>
          </Pressable>
        </>
      ) : null}
    </View>
  );
}
