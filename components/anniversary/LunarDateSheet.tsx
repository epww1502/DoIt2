import { useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Chip, Text, TextField } from '@/components/atoms';
import { SheetPanel } from '@/components/atoms/SheetPanel';
import {
  exactLunar,
  fromLunar,
  lunarLabel,
  type LunarDate,
} from '@/lib/anniversary/lunar';
import { cn } from '@/lib/utils';

/** 바꿀 수 있는 해 (korean-lunar-calendar) */
const MIN_YEAR = 1900;
const MAX_YEAR = 2050;
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);
const DAYS = Array.from({ length: 30 }, (_, i) => i + 1);

/**
 * 음력 날짜 고르기. 양력 달력에는 음력 2월 30일 같은 날이 없어서 따로 둔다.
 * 해는 적고, 달과 날은 누르고, 그해에 그 달의 윤달이 있으면 윤달도 고른다.
 */
export function LunarDateSheet({
  visible,
  value,
  onChange,
  onClose,
}: {
  visible: boolean;
  value: LunarDate;
  /** 고른 날을 양력 'YYYY-MM-DD'로 */
  onChange: (solar: string) => void;
  onClose: () => void;
}) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      {/* 열 때마다 지금 값에서 시작한다 */}
      {visible ? (
        <Picker value={value} onChange={onChange} onClose={onClose} />
      ) : null}
    </Modal>
  );
}

function Picker({
  value,
  onChange,
  onClose,
}: {
  value: LunarDate;
  onChange: (solar: string) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [yearText, setYearText] = useState(String(value.year));
  const [month, setMonth] = useState(value.month);
  const [day, setDay] = useState(value.day);
  const [leap, setLeap] = useState(value.leap);

  const year = Number(yearText);
  const yearOk =
    /^\d{4}$/.test(yearText) && year >= MIN_YEAR && year <= MAX_YEAR;
  // 그해에 이 달의 윤달이 있는지 (1일로 본다)
  const hasLeap =
    yearOk && exactLunar({ year, month, day: 1, leap: true }) !== null;
  const picked: LunarDate = { year, month, day, leap: leap && hasLeap };
  const solar = yearOk ? fromLunar(picked) : null;
  // 그달이 29일까지라 30일이 없으면 알려 준다
  const moved = solar !== null && exactLunar(picked) === null;

  return (
    <View className="flex-1 justify-end">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="닫기"
        onPress={onClose}
        className="absolute inset-0 bg-black/40"
      />
      <SheetPanel onClose={onClose} handleOnly style={{ maxHeight: '90%' }}>
        <View
          className="shrink rounded-t-3xl bg-background pt-3"
          style={{ paddingBottom: insets.bottom + 12 }}
        >
          <View className="mb-2 h-1 w-10 self-center rounded-full bg-border" />
          <Text weight="700" size={18} className="px-5 pb-2">
            음력 날짜
          </Text>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerClassName="gap-5 px-5 pb-4 pt-2"
          >
            <View className="gap-2">
              <Text weight="600" size={14}>
                해
              </Text>
              <View className="flex-row items-center gap-2">
                <View className="w-28">
                  <TextField
                    value={yearText}
                    onChangeText={(t) =>
                      setYearText(t.replace(/\D/g, '').slice(0, 4))
                    }
                    keyboardType="number-pad"
                    maxLength={4}
                    accessibilityLabel="음력 해"
                  />
                </View>
                <Text size={15}>년</Text>
              </View>
              {!yearOk && yearText.length === 4 ? (
                <Text size={12} className="text-destructive">
                  {`${MIN_YEAR}년부터 ${MAX_YEAR}년까지 고를 수 있어요`}
                </Text>
              ) : null}
            </View>

            <View className="gap-2">
              <Text weight="600" size={14}>
                달
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {MONTHS.map((m) => (
                  <Chip
                    key={m}
                    label={`${m}월`}
                    selected={m === month}
                    onPress={() => setMonth(m)}
                  />
                ))}
              </View>
              {hasLeap ? (
                <View className="flex-row items-center gap-2">
                  <Chip
                    label={`윤${month}월`}
                    selected={leap}
                    onPress={() => setLeap(!leap)}
                  />
                  <Text variant="muted" size={12}>
                    {`${year}년에는 윤${month}월이 있어요`}
                  </Text>
                </View>
              ) : null}
            </View>

            <View className="gap-2">
              <Text weight="600" size={14}>
                날
              </Text>
              <View className="flex-row flex-wrap gap-1.5">
                {DAYS.map((d) => (
                  <Pressable
                    key={d}
                    accessibilityRole="button"
                    accessibilityState={{ selected: d === day }}
                    accessibilityLabel={`${d}일`}
                    onPress={() => setDay(d)}
                    className={cn(
                      'h-10 w-10 items-center justify-center rounded-full active:opacity-70',
                      d === day ? 'bg-primary' : 'bg-accent'
                    )}
                  >
                    <Text
                      weight="600"
                      size={14}
                      className={
                        d === day ? 'text-primary-foreground' : undefined
                      }
                    >
                      {d}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <Text variant="muted" size={13}>
              {solar
                ? `${lunarLabel(picked, true)}는 양력 ${solar.replace(/^(\d+)-0?(\d+)-0?(\d+)$/, '$1년 $2월 $3일')}이에요${
                    moved ? ' (그해 그달은 29일까지라 29일로 봐요)' : ''
                  }`
                : '해를 네 자리로 적어 주세요'}
            </Text>
          </ScrollView>
          <View className="px-5 pt-2">
            <Button
              label="고르기"
              disabled={!solar}
              onPress={() => {
                if (!solar) return;
                onChange(solar);
                onClose();
              }}
            />
          </View>
        </View>
      </SheetPanel>
    </View>
  );
}
