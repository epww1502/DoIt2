import { Image } from 'expo-image';
import { ImageOff } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/atoms';
import { photoImageSource, usePhotoState } from '@/components/bucket/DonePhoto';

export type LetterPhoto = { uri?: string | null; path?: string | null };

/** 편지 위쪽에 테이프로 붙인 사진 한 장. 정한 높이 안에 여백까지 들어간다 */
export function Polaroid({
  photo,
  width,
  height,
  unit = 1,
  onPress,
  onSettled,
}: {
  photo: LetterPhoto;
  width: number;
  height: number;
  unit?: number;
  onPress?: () => void;
  /** 사진이 다 나왔거나(true) 불러오지 못했을 때(false) */
  onSettled?: (ok: boolean) => void;
}) {
  const { uri, failed } = usePhotoState(photo.uri, photo.path);
  const [broken, setBroken] = useState<string | null>(null);
  const missing = failed || (!!uri && broken === uri);
  useEffect(() => {
    if (missing) onSettled?.(false);
  }, [missing, onSettled]);

  // 위는 테이프, 아래는 그림자와 글 사이 여백
  const top = 14 * unit;
  const cardHeight = height - top - 24 * unit;
  const pad = 9 * unit;
  const foot = 28 * unit;
  const cardWidth = Math.min(
    width - 16 * unit,
    ((cardHeight - pad - foot) * 4) / 3 + pad * 2
  );
  return (
    <View style={{ height, paddingTop: top, alignItems: 'center' }}>
      <Pressable
        accessibilityRole={onPress ? 'imagebutton' : 'image'}
        accessibilityLabel={onPress ? '편지 사진 크게 보기' : '편지 사진'}
        disabled={!onPress}
        onPress={onPress}
        style={{
          width: cardWidth,
          height: cardHeight,
          backgroundColor: '#FFFFFF',
          borderRadius: 6 * unit,
          padding: pad,
          paddingBottom: foot,
          transform: [{ rotate: '-1.5deg' }],
          boxShadow: `0px ${4 * unit}px ${14 * unit}px rgba(0,0,0,0.13)`,
        }}
      >
        {missing ? (
          <View className="flex-1 items-center justify-center bg-gray-200">
            <Icon as={ImageOff} size={24 * unit} color="#6B7280" />
          </View>
        ) : (
          <Image
            source={photoImageSource(uri)}
            style={{ flex: 1 }}
            contentFit="cover"
            onLoad={() => onSettled?.(true)}
            onError={() => setBroken(uri)}
          />
        )}
        <View
          style={{
            position: 'absolute',
            top: -10 * unit,
            left: cardWidth / 2 - 32 * unit,
            width: 64 * unit,
            height: 20 * unit,
            borderRadius: 2 * unit,
            backgroundColor: 'rgba(244,163,188,0.69)',
          }}
        />
      </Pressable>
    </View>
  );
}
