import { Plus, type LucideIcon } from 'lucide-react-native';
import {
  Pressable,
  StyleSheet,
  type PressableProps,
  type ViewStyle,
} from 'react-native';

import { useSurface } from '@/hooks/useSurface';
import { usePrimaryColor } from '@/store/useSettingsStore';

import { Icon } from './Icon';

type FabProps = Omit<PressableProps, 'children' | 'style'> & {
  accessibilityLabel: string;
  icon?: LucideIcon;
  /** 어두운 배경 위에서는 비치지 않게 */
  solid?: boolean;
};

/** 오른쪽 아래 + 플로팅 버튼. 탭바와 같은 반투명 바탕에 아이콘만 테마색 */
export function Fab({ icon = Plus, solid = false, ...props }: FabProps) {
  const primary = usePrimaryColor();
  const surface = useSurface();
  return (
    <Pressable
      accessibilityRole="button"
      style={[
        styles.button,
        {
          backgroundColor: `${surface.card}${solid ? '' : 'DB'}`,
          borderColor: `${surface.border}CC`,
        },
      ]}
      {...props}
    >
      <Icon as={icon} size={28} color={primary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 60,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 30,
    borderWidth: 1,
    boxShadow: '0 3px 12px rgba(60, 45, 35, 0.16)',
  } satisfies ViewStyle,
});
