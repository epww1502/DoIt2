import dayjs from 'dayjs';
import { Pressable, View } from 'react-native';

import { Chip, Text } from '@/components/atoms';
import { nthChoices, ruleLabel } from '@/lib/anniversary/dates';
import type { AnniversaryKind, AnniversaryRule } from '@/lib/anniversary/types';
import { cn } from '@/lib/utils';

type RuleFieldProps = {
  kind: AnniversaryKind;
  date: string;
  value: AnniversaryRule[];
  onChange: (value: AnniversaryRule[]) => void;
};

type RuleType = AnniversaryRule['type'];

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const EVERY = [1, 2, 3, 4];

/** 그 반복을 처음 골랐을 때: 정한 날짜에 맞춘다 */
function initialRule(type: RuleType, date: string): AnniversaryRule {
  const d = dayjs(date);
  switch (type) {
    case 'days':
      return { type, n: 100 };
    case 'year':
      return { type };
    case 'month':
      return { type, day: d.date() };
    case 'week':
      return { type, every: 1, days: [d.day()] };
    case 'lunar':
      return { type };
  }
}

/** 언제 돌아오는지. 사귄 날은 여러 개를 같이, 나머지는 하나만 고른다 */
export function RuleField({ kind, date, value, onChange }: RuleFieldProps) {
  if (kind === 'couple') {
    const options: { type: RuleType; label: string }[] = [
      { type: 'days', label: '100일마다' },
      { type: 'year', label: '매년' },
      { type: 'month', label: '매달' },
    ];
    return (
      <View className="flex-row flex-wrap gap-2">
        {options.map(({ type, label }) => {
          const on = value.some((r) => r.type === type);
          return (
            <Chip
              key={type}
              label={label}
              selected={on}
              onPress={() => {
                // 하나는 남긴다 (챙길 날이 없으면 알릴 것도 없다)
                if (on && value.length === 1) return;
                onChange(
                  on
                    ? value.filter((r) => r.type !== type)
                    : [...value, initialRule(type, date)]
                );
              }}
            />
          );
        })}
      </View>
    );
  }

  const rule = value[0] ?? null;
  const options: { type: RuleType | null; label: string }[] = [
    { type: null, label: '안 함' },
    { type: 'year', label: '매년' },
    { type: 'month', label: '매달' },
    { type: 'week', label: '매주' },
    ...(kind === 'custom'
      ? [{ type: 'days' as const, label: '100일마다' }]
      : []),
  ];
  return (
    <View className="gap-3">
      <View className="flex-row flex-wrap gap-2">
        {options.map(({ type, label }) => (
          <Chip
            key={label}
            label={label}
            selected={(rule?.type ?? null) === type}
            onPress={() => {
              if ((rule?.type ?? null) === type) return;
              onChange(type ? [initialRule(type, date)] : []);
            }}
          />
        ))}
      </View>
      {rule?.type === 'year' || rule?.type === 'month' ? (
        <DateChoices rule={rule} date={date} onChange={(r) => onChange([r])} />
      ) : null}
      {rule?.type === 'week' ? (
        <WeekChoices rule={rule} onChange={(r) => onChange([r])} />
      ) : null}
    </View>
  );
}

/** 정한 날짜로 만들 수 있는 것들: '매달 16일', '매달 셋째 주 토요일', '매달 마지막 날' */
function DateChoices({
  rule,
  date,
  onChange,
}: {
  rule: Extract<AnniversaryRule, { type: 'year' | 'month' }>;
  date: string;
  onChange: (rule: AnniversaryRule) => void;
}) {
  const day = dayjs(date).date();
  const nths = nthChoices(date);
  const choices: AnniversaryRule[] =
    rule.type === 'year'
      ? [
          { type: 'year' },
          ...nths.map((nth) => ({ type: 'year', nth }) as const),
        ]
      : [
          ...(day < 31 ? [{ type: 'month', day } as const] : []),
          ...nths.map((nth) => ({ type: 'month', day, nth }) as const),
          { type: 'month', day: 31 },
        ];
  const current = ruleLabel(rule, date);
  return (
    <View className="gap-2 rounded-2xl p-4 bg-accent">
      <Text variant="muted" size={12}>
        위에서 고른 날짜에 맞췄어요
      </Text>
      <View className="flex-row flex-wrap gap-2">
        {choices.map((choice) => {
          const label = ruleLabel(choice, date);
          return (
            <Chip
              key={label}
              label={label}
              selected={label === current}
              onPress={() => onChange(choice)}
            />
          );
        })}
      </View>
    </View>
  );
}

function WeekChoices({
  rule,
  onChange,
}: {
  rule: Extract<AnniversaryRule, { type: 'week' }>;
  onChange: (rule: AnniversaryRule) => void;
}) {
  return (
    <View className="gap-3 rounded-2xl p-4 bg-accent">
      <View className="flex-row flex-wrap gap-2">
        {EVERY.map((every) => (
          <Chip
            key={every}
            label={every === 1 ? '매주' : `${every}주마다`}
            selected={rule.every === every}
            onPress={() => onChange({ ...rule, every })}
          />
        ))}
      </View>
      {/* 일곱 요일이 한 줄에 */}
      <View className="flex-row gap-1.5">
        {WEEKDAYS.map((label, day) => {
          const on = rule.days.includes(day);
          return (
            <Pressable
              key={label}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${label}요일`}
              onPress={() => {
                if (on && rule.days.length === 1) return;
                onChange({
                  ...rule,
                  days: on
                    ? rule.days.filter((d) => d !== day)
                    : [...rule.days, day].sort((a, b) => a - b),
                });
              }}
              className={cn(
                'h-10 flex-1 items-center justify-center rounded-full border',
                on ? 'border-primary bg-primary' : 'border-border bg-card'
              )}
            >
              <Text
                size={14}
                weight="500"
                className={on ? 'text-primary-foreground' : 'text-foreground'}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
