import { View } from 'react-native';

import { Icon } from '@/components/atoms';
import { ANNIVERSARY_STYLE } from '@/constants/anniversaryStyle';
import { useThemeMode } from '@/contexts/ThemeModeContext';
import type { AnniversaryKind } from '@/lib/anniversary/types';

/** 기념일 종류 아이콘 동그라미 */
export function KindIcon({
  kind,
  size = 44,
}: {
  kind: AnniversaryKind;
  size?: number;
}) {
  const { colorScheme } = useThemeMode();
  const { icon, ramp, filledInDark } = ANNIVERSARY_STYLE[kind];
  const tint = ramp[colorScheme];
  return (
    <View
      className="items-center justify-center rounded-full"
      style={{ width: size, height: size, backgroundColor: tint.bg }}
    >
      <Icon
        as={icon}
        size={Math.round(size * 0.48)}
        color={tint.fg}
        fill={filledInDark && colorScheme === 'dark' ? tint.fg : 'none'}
      />
    </View>
  );
}
