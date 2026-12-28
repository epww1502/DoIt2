import { Plus, type LucideIcon } from 'lucide-react-native';
import { Pressable, type PressableProps } from 'react-native';

import { SOFT_SHADOW } from '@/constants/shadow';

import { Icon } from './Icon';

type FabProps = Omit<PressableProps, 'children' | 'style'> & {
  accessibilityLabel: string;
  icon?: LucideIcon;
};

/** 오른쪽 아래 + 플로팅 버튼. 목록을 덜 가리게 탭바(60)보다 조금 작다 */
export function Fab({ icon = Plus, ...props }: FabProps) {
  return (
    <Pressable
      accessibilityRole="button"
      style={SOFT_SHADOW}
      className="h-12 w-12 items-center justify-center rounded-full bg-primary active:scale-95 active:opacity-80"
      {...props}
    >
      {/* + 는 글자가 아니라 큰 그림이라 흰색을 그대로 둔다 */}
      <Icon as={icon} size={24} color="#FFFFFF" />
    </Pressable>
  );
}
