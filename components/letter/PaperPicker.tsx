import { Pressable, View } from 'react-native';

import { Text } from '@/components/atoms';
import { PaperBackground } from '@/components/letter/PaperBackground';
import { PAPERS, type PaperKey } from '@/lib/anniversary/letter';
import { cn } from '@/lib/utils';

/** 편지지 여섯 가지. compact면 쓰는 화면 아래에 한 줄로 작게 */
export function PaperPicker({
  value,
  onChange,
  compact = false,
}: {
  value: string;
  onChange: (key: PaperKey) => void;
  compact?: boolean;
}) {
  return (
    <View
      accessibilityRole="radiogroup"
      className={cn('flex-row flex-wrap', compact ? 'gap-y-3' : 'gap-y-4')}
    >
      {PAPERS.map((paper) => {
        const on = paper.key === value;
        return (
          <Pressable
            key={paper.key}
            accessibilityRole="radio"
            accessibilityLabel={`${paper.label} 편지지`}
            accessibilityState={{ checked: on }}
            onPress={() => onChange(paper.key)}
            className="items-center gap-1.5 px-1 active:opacity-70"
            style={{ width: compact ? '16.66%' : '33.33%' }}
          >
            <View
              className={cn(
                'w-full border-[3px] p-0.5',
                compact ? 'rounded-2xl' : 'rounded-3xl',
                on ? 'border-primary' : 'border-transparent'
              )}
            >
              <View
                className={cn(
                  'overflow-hidden border border-border',
                  compact ? 'rounded-xl' : 'rounded-2xl'
                )}
                style={{ height: compact ? 40 : 84 }}
              >
                <PaperBackground paper={paper} unit={compact ? 0.6 : 1} />
                {paper.rule ? (
                  <View className="flex-1 justify-evenly">
                    {[0, 1, 2, 3].slice(compact ? 2 : 0).map((i) => (
                      <View
                        key={i}
                        style={{ height: 1, backgroundColor: paper.rule }}
                      />
                    ))}
                  </View>
                ) : null}
              </View>
            </View>
            <Text
              // 웹에서는 고른 색이 남아 있어서 새로 그린다
              key={on ? 'on' : 'off'}
              weight="600"
              size={compact ? 11 : 13}
              numberOfLines={1}
              className={on ? 'text-primary' : 'text-foreground'}
            >
              {paper.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
