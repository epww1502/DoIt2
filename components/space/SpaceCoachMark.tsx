import {
  Modal,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Text } from '@/components/atoms';
import { usePrimaryColor } from '@/store/useSettingsStore';

export type TargetRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type SpaceCoachMarkProps = {
  /** 비춰 줄 곳 (앱 화면 맨 위부터 잰 위치). 공간 바꾸기 버튼 */
  target: TargetRect;
  /** 함께 쓰는 중인지 (알려 주는 말이 달라진다) */
  together: boolean;
  onClose: () => void;
};

/** 비추는 칸을 버튼보다 조금 넉넉하게 */
const PAD = 4;

/**
 * 시작 화면을 마친 뒤 한 번, 공간 바꾸기 버튼만 밝게 남기고 "여기서 추가할 수 있어요"를 알려 준다.
 * 어두운 막에 버튼과 같은 둥근 모양을 뚫는다. 어디를 눌러도 닫힌다.
 */
export function SpaceCoachMark({
  target,
  together,
  onClose,
}: SpaceCoachMarkProps) {
  const { width, height } = useWindowDimensions();
  const primary = usePrimaryColor();
  const left = Math.max(target.x - PAD, 0);
  const top = Math.max(target.y - PAD, 0);
  const right = Math.min(target.x + target.width + PAD, width);
  const bottom = Math.min(target.y + target.height + PAD, height);
  // 버튼(rounded-full)처럼 양 끝이 반원인 알약 모양
  const r = (bottom - top) / 2;
  const hole = `M${left + r} ${top}H${right - r}A${r} ${r} 0 0 1 ${right - r} ${bottom}H${left + r}A${r} ${r} 0 0 1 ${left + r} ${top}Z`;

  return (
    <Modal
      transparent
      visible
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="안내 닫기"
        onPress={onClose}
        className="flex-1"
      >
        {/* 화면 전체를 덮고 버튼 모양만 뚫는다 (evenodd: 겹친 안쪽은 칠하지 않는다) */}
        <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
          <Path
            d={`M0 0H${width}V${height * 2}H0Z ${hole}`}
            fill="#000"
            fillOpacity={0.6}
            fillRule="evenodd"
          />
          <Path d={hole} fill="none" stroke={primary} strokeWidth={2} />
        </Svg>
        {/* 말풍선: 버튼 바로 아래, 오른쪽에 맞춘다 */}
        <View
          pointerEvents="none"
          className="gap-2 rounded-2xl bg-card p-4"
          style={{
            position: 'absolute',
            top: bottom + 12,
            right: 16,
            maxWidth: 300,
          }}
        >
          <Text weight="700" size={16}>
            {together
              ? '다른 사람들과도 쓰고 싶다면'
              : '누군가와 같이 쓰고 싶어지면'}
          </Text>
          <Text size={14} className="text-muted-foreground">
            {together
              ? '여기를 눌러 친구, 가족과 쓸 버킷리스트를 따로 더 만들 수 있어요. 여러 개를 오가며 볼 수 있어요.'
              : '여기를 눌러 함께 쓰는 버킷리스트를 만들고 초대할 수 있어요.'}
          </Text>
          <Text weight="600" size={14} className="text-right text-primary">
            알겠어요
          </Text>
        </View>
      </Pressable>
    </Modal>
  );
}
