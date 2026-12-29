import { View } from 'react-native';

import { Text } from '@/components/atoms';
import { SPACE_ICON } from '@/constants/spaceIcon';
import { useThemeMode } from '@/contexts/ThemeModeContext';
import { useAllSpaceList } from '@/hooks/useAllSpaces';
import { cn } from '@/lib/utils';

import { PERSONAL } from './SpaceSwitcher';

/**
 * 옆의 긴 설명과 같이 줄어들면 짧은 이름은 말줄임표도 못 들어가 글자·이모지가 반쯤 잘린다.
 * 짧은 이름(이모지 하나 등)은 줄이지 않고, 긴 이름은 이만큼까지만 줄인다
 */
const SHORT_NAME = 5;
const LONG_NAME_MIN_WIDTH = 72;

/** 전체 보기: 항목이 어느 공간 것인지 보여주는 작은 이름표 (색은 공간 아이콘 색) */
export function SpaceTag({
  spaceId,
  inline = false,
}: {
  spaceId: string | null;
  /** 배지들과 한 줄에 놓을 때 (세로 가운데) */
  inline?: boolean;
}) {
  const spaces = useAllSpaceList();
  const { colorScheme } = useThemeMode();
  const space =
    spaceId === null ? PERSONAL : spaces.find((s) => s.id === spaceId);
  if (!space) return null;
  const tint = SPACE_ICON[space.emoji]?.ramp[colorScheme];
  // 여러 글자로 이어 붙인 이모지(가족 등)도 짧게 센다
  const length = [...space.name.replace(/[\u200d\ufe0f]/g, '')].length;
  return (
    <View
      className={cn(
        'rounded-full px-2 py-0.5 bg-accent',
        inline ? 'max-w-[96px] self-center' : 'max-w-[140px] self-start'
      )}
      style={[
        length <= SHORT_NAME
          ? { flexShrink: 0 }
          : { flexShrink: 1, minWidth: LONG_NAME_MIN_WIDTH },
        tint ? { backgroundColor: tint.bg } : null,
      ]}
    >
      <Text
        weight="600"
        size={11}
        numberOfLines={1}
        style={tint ? { color: tint.fg } : null}
      >
        {space.name}
      </Text>
    </View>
  );
}
