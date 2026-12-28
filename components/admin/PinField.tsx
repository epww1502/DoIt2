import { View } from 'react-native';

import { TextField } from '@/components/atoms';
import { FieldLabel } from '@/components/bucket/FieldLabel';
import { ADMIN_PIN_LENGTH } from '@/lib/admin';

const digits = (text: string) =>
  text.replace(/[^0-9]/g, '').slice(0, ADMIN_PIN_LENGTH);

/** 관리자 PIN 칸 (숫자 6자리, 가려서 보인다) */
export function PinField({
  label,
  value,
  onChangeText,
  autoFocus,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  autoFocus?: boolean;
}) {
  return (
    <View>
      <FieldLabel>{label}</FieldLabel>
      <TextField
        value={value}
        onChangeText={(text) => onChangeText(digits(text))}
        placeholder={`숫자 ${ADMIN_PIN_LENGTH}자리`}
        keyboardType="number-pad"
        secureTextEntry
        maxLength={ADMIN_PIN_LENGTH}
        autoFocus={autoFocus}
      />
    </View>
  );
}
