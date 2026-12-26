import { Check } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Chip, Icon, Text } from '@/components/atoms';
import {
  ChristmasLights,
  ChristmasTree,
  PINE,
} from '@/components/christmas/ChristmasArt';
import { ItemIcon } from '@/components/bucket/ItemIcon';
import type { AiSuggestion } from '@/lib/bucket/aiDraft';
import type { SeasonPicks } from '@/lib/bucket/templates';
import { getCategory } from '@/lib/bucket/types';
import { cn } from '@/lib/utils';

type SeasonSectionProps = {
  seasons: SeasonPicks[];
  selected: Set<string>;
  disabled: boolean;
  onToggle: (title: string) => void;
};

/**
 * 추천 화면 맨 위의 계절 모음 (크리스마스, 연말·새해). 옆으로 넘겨 보며 고른다.
 * 두 모음이 겹치는 날에는 칩으로 바꿔 본다
 */
export function SeasonSection({
  seasons,
  selected,
  disabled,
  onToggle,
}: SeasonSectionProps) {
  const [key, setKey] = useState(seasons[0]?.collection.key);
  const current = seasons.find((s) => s.collection.key === key) ?? seasons[0];
  if (!current) return null;
  return (
    <View className="-mx-5 gap-3 pb-3 pt-1">
      <View className="gap-2 px-5">
        {current.collection.key === 'xmas' ? (
          <View
            className="flex-row items-center gap-3 overflow-hidden rounded-3xl px-4 pb-3 pt-6"
            style={{ backgroundColor: PINE }}
          >
            <ChristmasLights />
            <ChristmasTree size={48} />
            <View className="flex-1 gap-0.5">
              <Text weight="700" size={17} className="text-white">
                {current.collection.title}
              </Text>
              <Text size={13} className="text-white/90">
                마음 가는 것 하나면 충분해요.{'\n'}따뜻한 크리스마스 보내요
              </Text>
            </View>
          </View>
        ) : (
          <Text weight="700" size={17}>
            {current.collection.title}
          </Text>
        )}
        {seasons.length > 1 ? (
          <View className="flex-row gap-2">
            {seasons.map(({ collection, items }) => (
              <Chip
                key={collection.key}
                label={`${collection.title.replace(' 추천 모음', '')} ${items.length}`}
                selected={collection.key === current.collection.key}
                onPress={() => setKey(collection.key)}
              />
            ))}
          </View>
        ) : null}
      </View>
      <ScrollView
        // 모음을 바꾸면 처음부터 본다
        key={current.collection.key}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="gap-2 px-5"
      >
        {current.items.map((item) => (
          <SeasonCard
            key={item.title}
            item={item}
            selected={selected.has(item.title)}
            disabled={disabled}
            onPress={() => onToggle(item.title)}
          />
        ))}
      </ScrollView>
    </View>
  );
}

function SeasonCard({
  item,
  selected,
  disabled,
  onPress,
}: {
  item: AiSuggestion;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      disabled={disabled}
      onPress={onPress}
      className={cn(
        'w-44 gap-2 rounded-2xl border-2 bg-card p-3',
        selected ? 'border-primary' : 'border-border'
      )}
    >
      <View className="flex-row items-start justify-between">
        <ItemIcon item={item} size={36} iconSize={18} />
        <View
          className={cn(
            'h-6 w-6 items-center justify-center rounded-full border-2',
            selected
              ? 'border-primary bg-primary'
              : 'border-muted bg-background'
          )}
        >
          {selected ? (
            <Icon as={Check} size={14} className="text-primary-foreground" />
          ) : null}
        </View>
      </View>
      <Text weight="600" size={14} numberOfLines={2} className="min-h-[40px]">
        {item.title}
      </Text>
      <Text variant="muted" size={12} numberOfLines={1}>
        {getCategory(item.category).label}
        {item.location ? ` · ${item.location}` : ''}
      </Text>
    </Pressable>
  );
}
