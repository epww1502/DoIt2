import { Pressable, ScrollView } from 'react-native';

import { Text } from '@/components/atoms';
import { hapticSelect } from '@/lib/haptics';
import { cn } from '@/lib/utils';

type YearPickerProps = {
  /** 기록이 있는 해 (최근 해부터) */
  years: number[];
  year: number;
  onPick: (year: number) => void;
};

/** 돌아볼 해 고르기. 고를 해가 하나뿐이면 보이지 않는다 */
export function YearPicker({ years, year, onPick }: YearPickerProps) {
  if (years.length < 2) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      className="flex-grow-0"
      contentContainerClassName="grow justify-center gap-1 px-5 pb-2.5"
    >
      {years.map((y) => {
        const selected = y === year;
        return (
          <Pressable
            key={y}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={`${y}년 돌아보기`}
            hitSlop={{ top: 6, bottom: 6 }}
            onPress={() => {
              if (selected) return;
              hapticSelect();
              onPick(y);
            }}
            className={cn(
              'h-8 items-center justify-center rounded-full px-3.5 active:opacity-60',
              selected && 'bg-accent'
            )}
          >
            <Text
              size={13}
              weight={selected ? '700' : '500'}
              className={selected ? 'text-primary' : 'text-muted-foreground'}
            >
              {y}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
