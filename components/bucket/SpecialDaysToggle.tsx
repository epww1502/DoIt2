import { View } from 'react-native';

import { AppSwitch } from '@/components/atoms/AppSwitch';
import { Text } from '@/components/atoms';
import { useSettingsStore } from '@/store/useSettingsStore';

/** 날짜 위에 두는 스위치: 설날·어버이날 같은 특별한 날을 보일지 (설정의 것과 같은 값) */
export function SpecialDaysToggle() {
  const on = useSettingsStore((s) => s.specialDays);
  const setOn = useSettingsStore((s) => s.setSpecialDays);
  return (
    <View className="flex-row items-center justify-between">
      <Text variant="muted" size={13}>
        특별한 날 보기
      </Text>
      <AppSwitch
        accessibilityLabel="특별한 날 보기"
        value={on}
        onValueChange={setOn}
      />
    </View>
  );
}
