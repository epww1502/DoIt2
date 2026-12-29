import { Image } from 'expo-image';
import { X } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/atoms';
import {
  photoImageSource,
  usePhotoSource,
} from '@/components/bucket/DonePhoto';
import type { RecordPhoto } from '@/lib/bucket/types';
import { cn } from '@/lib/utils';

/** 사진 칸 크기 */
export const RECORD_THUMB_SIZE = 96;

/** 사진 왼쪽 아래 '대표' 표시 */
export function CoverBadge() {
  return (
    <View className="absolute bottom-1 left-1 rounded-full bg-primary px-1.5 py-0.5">
      <Text size={10} weight="700" className="text-white">
        대표
      </Text>
    </View>
  );
}

/** 기록 사진 한 칸: 오른쪽 위 X로 빼고, 꾹 누르면 대표로 (정할 수 있을 때만). 대표 사진엔 '대표' 표시 */
export function RecordPhotoThumb({
  photo,
  cover,
  onLongPress,
  onRemove,
}: {
  photo: RecordPhoto;
  cover: boolean;
  /** 꾹 누르면 대표 사진으로 */
  onLongPress?: () => void;
  onRemove: () => void;
}) {
  const uri = usePhotoSource(photo.uri, photo.path);
  return (
    <Pressable
      accessibilityRole="imagebutton"
      accessibilityLabel={cover ? '대표 사진' : '사진'}
      accessibilityHint={
        onLongPress ? '꾹 누르면 대표 사진으로 정해요' : undefined
      }
      onLongPress={onLongPress}
      className={cn(
        'overflow-hidden rounded-2xl bg-accent active:opacity-80',
        cover && 'border-2 border-primary'
      )}
      style={{ width: RECORD_THUMB_SIZE, height: RECORD_THUMB_SIZE }}
    >
      <Image
        source={photoImageSource(uri)}
        style={{ width: '100%', height: '100%' }}
        contentFit="cover"
      />
      {cover ? <CoverBadge /> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="사진 빼기"
        hitSlop={6}
        onPress={onRemove}
        className="absolute right-1.5 top-1.5 h-6 w-6 items-center justify-center rounded-full bg-black/60"
      >
        <Icon as={X} size={14} className="text-white" />
      </Pressable>
    </Pressable>
  );
}
