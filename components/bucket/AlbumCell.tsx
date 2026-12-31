import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';

import {
  photoImageSource,
  usePhotoSource,
} from '@/components/bucket/DonePhoto';
import { LikeCount } from '@/components/bucket/LikeCount';
import type { AlbumPhoto } from '@/lib/bucket/album';

/** 사진 한 칸 (정사각형). 하트가 있으면 오른쪽 아래에 수 */
export function AlbumCell({
  photo,
  size,
  likes,
  onPress,
}: {
  photo: AlbumPhoto;
  size: number;
  likes: number;
  onPress: () => void;
}) {
  const uri = usePhotoSource(photo.uri, photo.path);
  return (
    <Pressable
      accessibilityRole="imagebutton"
      accessibilityLabel={`${photo.item.title} 사진 크게 보기`}
      onPress={onPress}
      className="overflow-hidden rounded-md bg-accent active:opacity-70"
      style={{ width: size, height: size }}
    >
      <Image
        source={photoImageSource(uri)}
        style={{ width: size, height: size }}
        contentFit="cover"
        transition={120}
      />
      <View className="absolute bottom-1 right-1" pointerEvents="none">
        <LikeCount count={likes} small />
      </View>
    </Pressable>
  );
}
