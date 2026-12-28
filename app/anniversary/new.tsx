import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { KindIcon } from '@/components/anniversary/KindIcon';
import { Button, NavBar, Text } from '@/components/atoms';
import { BottomBar } from '@/components/bucket/BottomBar';
import {
  ANNIVERSARY_KINDS,
  ANNIVERSARY_META,
  type AnniversaryKind,
} from '@/lib/anniversary/types';
import { cn } from '@/lib/utils';

/** 기념일 추가 1: 어떤 날인지 고른다 (고르면 알맞은 반복이 채워진다) */
export default function NewAnniversaryScreen() {
  const [kind, setKind] = useState<AnniversaryKind>('couple');
  const rows = [0, 2, 4].map((i) => ANNIVERSARY_KINDS.slice(i, i + 2));
  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-background">
      <NavBar title="기념일 추가" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerClassName="gap-3 px-5 pb-8 pt-2"
      >
        <Text variant="muted" size={15}>
          어떤 날인가요?
        </Text>
        {rows.map((row) => (
          <View key={row[0]} className="flex-row gap-3">
            {row.map((key) => {
              const { label, hint } = ANNIVERSARY_META[key];
              const selected = key === kind;
              return (
                <Pressable
                  key={key}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${label}, ${hint}`}
                  onPress={() => setKind(key)}
                  className={cn(
                    'flex-1 items-center gap-1 rounded-3xl border-2 px-2 py-5',
                    selected
                      ? 'border-primary bg-accent'
                      : 'border-border bg-card'
                  )}
                >
                  <KindIcon kind={key} size={52} />
                  <Text weight="700" size={16} className="mt-1">
                    {label}
                  </Text>
                  <Text variant="muted" size={12}>
                    {hint}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </ScrollView>
      <BottomBar>
        <Button
          label="다음"
          onPress={() =>
            router.push({ pathname: '/anniversary/edit', params: { kind } })
          }
        />
      </BottomBar>
    </SafeAreaView>
  );
}
