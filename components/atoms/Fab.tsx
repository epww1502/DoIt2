import { Plus } from 'lucide-react-native';
import { Pressable, type PressableProps } from 'react-native';

import { cn } from '@/lib/utils';

import { SOFT_SHADOW } from '@/constants/shadow';

import { Icon } from './Icon';

type FabProps = Omit<PressableProps, 'children'> & {
  accessibilityLabel: string;
  className?: string;
};

/** 오른쪽 아래 + 플로팅 버튼 */
export function Fab({ className, ...props }: FabProps) {
  return (
    <Pressable
      accessibilityRole="button"
      style={SOFT_SHADOW}
      className={cn(
        'h-14 w-14 items-center justify-center rounded-full bg-primary active:scale-95 active:opacity-80',
        className
      )}
      {...props}
    >
      {/* + 는 글자가 아니라 큰 그림이라 흰색을 그대로 둔다 */}
      <Icon as={Plus} size={26} color="#FFFFFF" />
    </Pressable>
  );
}
