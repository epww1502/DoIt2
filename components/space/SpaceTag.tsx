import { View } from 'react-native';

import { Text } from '@/components/atoms';
import { SPACE_ICON } from '@/constants/spaceIcon';
import { useThemeMode } from '@/contexts/ThemeModeContext';
import { useAllSpaceList } from '@/hooks/useAllSpaces';

import { PERSONAL } from './SpaceSwitcher';

/** 전체 보기: 항목이 어느 공간 것인지 보여주는 작은 이름표 (색은 공간 아이콘 색) */
export function SpaceTag({ spaceId }: { spaceId: string | null }) {
  const spaces = useAllSpaceList();
  const { colorScheme } = useThemeMode();
  const space =
    spaceId === null ? PERSONAL : spaces.find((s) => s.id === spaceId);
  if (!space) return null;
  const tint = SPACE_ICON[space.emoji]?.ramp[colorScheme];
  return (
    <View
      className="max-w-[140px] shrink self-start rounded-full px-2 py-0.5 bg-accent"
      style={tint ? { backgroundColor: tint.bg } : null}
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
