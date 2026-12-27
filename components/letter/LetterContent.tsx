import dayjs from 'dayjs';
import { useState } from 'react';
import {
  PixelRatio,
  Platform,
  useWindowDimensions,
  View,
  type TextStyle,
} from 'react-native';

import { Text } from '@/components/atoms';
import { Polaroid, type LetterPhoto } from '@/components/letter/Polaroid';
import { fromText, LINE, paperOf, type Letter } from '@/lib/anniversary/letter';

/** 사진이 차지하는 줄 수 */
const PHOTO_LINES = 8;

/** 줄 높이. 픽셀에 맞춰야 줄이 많아져도 밀리지 않는다 */
export const lineOf = (unit: number) =>
  PixelRatio.roundToNearestPixel(LINE * unit);

/** 폰의 글자 크기 설정. 줄과 사진도 같이 커져야 해서 글자에 맡기지 않고 배율로 쓴다 */
export const useLetterScale = () =>
  Math.min(1.4, Math.max(1, useWindowDimensions().fontScale));

/** 한 줄 높이에 맞춘 글씨 */
export function letterText(unit: number, ink: string): TextStyle {
  return {
    color: ink,
    fontSize: 17 * unit,
    lineHeight: lineOf(unit),
    ...(Platform.OS === 'android' ? { includeFontPadding: false } : null),
  };
}

/** 줄 노트의 줄들. 글 줄마다 바로 아래에 긋는다 */
export function Rules({
  color,
  height,
  unit,
}: {
  color: string;
  height: number;
  unit: number;
}) {
  const line = lineOf(unit);
  return (
    <View pointerEvents="none" className="absolute inset-0 overflow-hidden">
      {Array.from({ length: Math.round(height / line) }, (_, i) => (
        <View
          key={i}
          style={{
            height: line,
            borderBottomWidth: unit,
            borderBottomColor: color,
          }}
        />
      ))}
    </View>
  );
}

/**
 * 편지 내용: 사진, 받는 사람, 글, 날짜와 이름. 화면에서 읽을 때도 저장할 때도 이것을 그린다.
 * 높이는 언제나 줄 높이의 배수라서, 저장할 때 어느 줄에서 나눠도 글자가 잘리지 않는다.
 */
export function LetterContent({
  letter,
  photo,
  width,
  unit = 1,
  onPhotoPress,
  onPhotoSettled,
  onHeight,
}: {
  letter: Letter;
  photo: LetterPhoto | null;
  width: number;
  unit?: number;
  onPhotoPress?: () => void;
  onPhotoSettled?: (ok: boolean) => void;
  onHeight?: (height: number) => void;
}) {
  const paper = paperOf(letter.paper);
  const line = lineOf(unit);
  const text = letterText(unit, paper.ink);
  const [writing, setWriting] = useState(0);
  return (
    <View
      style={{ width }}
      onLayout={(e) => onHeight?.(e.nativeEvent.layout.height)}
    >
      {photo ? (
        <Polaroid
          photo={photo}
          width={width}
          height={line * PHOTO_LINES}
          unit={unit}
          onPress={onPhotoPress}
          onSettled={onPhotoSettled}
        />
      ) : null}
      <View onLayout={(e) => setWriting(e.nativeEvent.layout.height)}>
        {paper.rule ? (
          <Rules color={paper.rule} height={writing} unit={unit} />
        ) : null}
        <Text
          allowFontScaling={false}
          numberOfLines={1}
          weight="600"
          style={[text, { fontSize: 19 * unit }]}
        >
          {`${letter.toName}에게`}
        </Text>
        <Text
          allowFontScaling={false}
          selectable={!!onPhotoPress}
          lineBreakStrategyIOS="hangul-word"
          style={text}
        >
          {letter.body}
        </Text>
        <View style={{ height: line }} />
        <Text allowFontScaling={false} style={[text, { textAlign: 'right' }]}>
          {dayjs(letter.day).format('YYYY년 M월 D일')}
        </Text>
        {letter.fromName ? (
          <Text
            allowFontScaling={false}
            numberOfLines={1}
            style={[text, { textAlign: 'right' }]}
          >
            {fromText(letter.fromName)}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
