import dayjs from 'dayjs';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/atoms';
import { CategoryIcon } from '@/components/bucket/CategoryIcon';
import {
  photoImageSource,
  usePhotoSource,
} from '@/components/bucket/DonePhoto';
import type { PastRecord } from '@/lib/anniversary/past';

const THUMB = 44;

/** 지난 기념일에 한 것 목록. 누르면 그 기록으로 */
export function PastRecordList({
  records,
  max = 5,
}: {
  records: PastRecord[];
  max?: number;
}) {
  if (records.length === 0) return null;
  return (
    <View className="gap-2">
      {records.slice(0, max).map((r) => (
        <Pressable
          key={r.item.id}
          accessibilityRole="button"
          accessibilityLabel={`${r.label}에 한 것, ${r.item.title}`}
          onPress={() =>
            router.push({ pathname: '/item/[id]', params: { id: r.item.id } })
          }
          className="flex-row items-center gap-3 rounded-2xl border border-border bg-card p-2.5 pr-3 active:opacity-80"
        >
          <Thumb record={r} />
          <View className="flex-1 gap-0.5">
            <Text size={12} className="text-muted-foreground" numberOfLines={1}>
              {`${dayjs(r.date).format('YYYY년 M월 D일')} · ${r.label}`}
            </Text>
            <Text weight="600" size={15} numberOfLines={1}>
              {r.item.title}
            </Text>
          </View>
          <Icon as={ChevronRight} size={16} className="text-muted-foreground" />
        </Pressable>
      ))}
    </View>
  );
}

function Thumb({ record }: { record: PastRecord }) {
  const photo = record.photos[0];
  const uri = usePhotoSource(photo?.uri, photo?.path);
  return (
    <View
      className="items-center justify-center overflow-hidden rounded-xl bg-accent"
      style={{ width: THUMB, height: THUMB }}
    >
      {photo ? (
        <Image
          source={photoImageSource(uri)}
          style={{ width: THUMB, height: THUMB }}
          contentFit="cover"
          transition={120}
        />
      ) : (
        <CategoryIcon category={record.item.category} size={22} />
      )}
    </View>
  );
}
