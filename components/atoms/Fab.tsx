import { Plus, type LucideIcon } from 'lucide-react-native';
import {
  Pressable,
  StyleSheet,
  type PressableProps,
  View,
  type ViewStyle,
} from 'react-native';

import { useSurface } from '@/hooks/useSurface';

import { GlassBackground } from './Glass';
import { usePrimaryColor } from '@/store/useSettingsStore';

import { Icon } from './Icon';

type FabProps = Omit<PressableProps, 'children' | 'style'> & {
  accessibilityLabel: string;
  icon?: LucideIcon;
  /** 어두운 배경 위에서는 비치지 않게 */
  solid?: boolean;
};

/**
 * 오른쪽 아래 + 플로팅 버튼. 탭바와 같은 흐린 유리 바탕에 아이콘만 테마색.
 * 버튼이 흐릴 화면 안에 있어서 안드로이드는 흐리지 못하고 반투명으로 보인다
 */
export function Fab({ icon = Plus, solid = false, ...props }: FabProps) {
  const primary = usePrimaryColor();
  const surface = useSurface();
  return (
    <Pressable
      accessibilityRole="button"
      style={[styles.button, { borderColor: `${surface.border}CC` }]}
      {...props}
    >
      <GlassBackground radius={30} solid={solid} />
      {/* 웹은 absolute 바탕이 그냥 놓인 아이콘 위에 그려져서 View로 감싸 순서를 지킨다 */}
      <View>
        <Icon as={icon} size={28} color={primary} />
      </View>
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
