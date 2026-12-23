import type { LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';

import { Icon } from './Icon';

type IconCircleProps = {
  icon: LucideIcon;
  /** 지름(px) */
  size?: number;
};

/** 화면 가운데에 크게 두는 그림: 연한 테마색 동그라미에 선 아이콘 (이모지 대신) */
export function IconCircle({ icon, size = 80 }: IconCircleProps) {
  return (
    <View
      className="items-center justify-center self-center rounded-full bg-accent"
      style={{ width: size, height: size }}
    >
      <Icon
        as={icon}
        size={Math.round(size * 0.46)}
        strokeWidth={1.75}
        className="text-primary"
      />
    </View>
  );
}
