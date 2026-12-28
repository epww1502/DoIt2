import { X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Icon, Text } from '@/components/atoms';
import { PhotoImage } from '@/components/bucket/DonePhoto';
import type { RecordPhoto } from '@/lib/bucket/types';

const HEIGHT = 64;
/** 양 끝 물결 수 */
const BUMPS = 3;
const FILL = { width: '100%', height: '100%', aspectRatio: undefined } as const;

/** 양 끝이 물결 모양인 알약 */
function wavyPill(w: number, h: number) {
  const r = h / BUMPS / 2;
  const x0 = r + 2;
  const x1 = w - r - 2;
  let d = `M ${x0} 0 L ${x1} 0`;
  for (let i = 0; i < BUMPS; i++) d += ` a ${r} ${r} 0 0 1 0 ${r * 2}`;
  d += ` L ${x0} ${h}`;
  for (let i = 0; i < BUMPS; i++) d += ` a ${r} ${r} 0 0 1 0 ${-r * 2}`;
  return `${d} Z`;
}

type YearReportBannerProps = {
  year: number;
  together: boolean;
  /** 오른쪽에 겹쳐 둘 사진 (최대 3장) */
  photos: RecordPhoto[];
  color: string;
  onPress: () => void;
  onDismiss: () => void;
};

/** 연말~1월 중순 홈 맨 위의 한 줄 배너: 누르면 한 해 리포트 */
export function YearReportBanner({
  year,
  together,
  photos,
  color,
  onPress,
  onDismiss,
}: YearReportBannerProps) {
  const [width, setWidth] = useState(0);
  const title = `${year} ${together ? '우리' : '나의'} 기록 리포트`;
  const line = `기록으로 보는 ${together ? '우리의' : '나의'} 1년`;
  const shown = photos.slice(0, 3);
  return (
    <View
      style={{ height: HEIGHT }}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      {width > 0 ? (
        <Svg
          width={width}
          height={HEIGHT}
          style={{ position: 'absolute', top: 0, left: 0 }}
        >
          <Path d={wavyPill(width, HEIGHT)} fill={color} />
        </Svg>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${line}`}
        onPress={onPress}
        className="flex-1 flex-row items-center pl-7 pr-12 active:opacity-80"
      >
        <View className="flex-1 gap-0.5">
          <Text
            weight="800"
            size={16}
            numberOfLines={1}
            className="text-primary-foreground"
          >
            {title}
          </Text>
          <Text
            size={12}
            numberOfLines={1}
            className="text-primary-foreground/80"
          >
            {line}
          </Text>
        </View>
        {/* 올해 사진 몇 장을 겹쳐서 */}
        <View
          className="flex-row items-center"
          style={{ width: shown.length ? 26 + shown.length * 16 : 0 }}
        >
          {shown.map((photo, i) => (
            <View
              key={photo.path ?? photo.uri ?? i}
              style={{
                position: 'absolute',
                left: i * 16,
                width: 34,
                height: 40,
                padding: 2,
                paddingBottom: 6,
                backgroundColor: '#FFFFFF',
                borderRadius: 4,
                transform: [{ rotate: `${(i - 1) * 9}deg` }],
                shadowColor: '#000',
                shadowOpacity: 0.18,
                shadowRadius: 3,
                elevation: 2,
              }}
            >
              <View style={{ flex: 1, overflow: 'hidden', borderRadius: 2 }}>
                <PhotoImage photo={photo} style={FILL} small />
              </View>
            </View>
          ))}
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title} 안내 닫기`}
        hitSlop={10}
        onPress={onDismiss}
        className="absolute bottom-0 right-5 top-0 justify-center active:opacity-60"
      >
        <Icon as={X} size={16} className="text-primary-foreground" />
      </Pressable>
    </View>
  );
}
