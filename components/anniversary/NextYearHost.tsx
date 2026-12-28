import dayjs from 'dayjs';
import { Check } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Icon, Text } from '@/components/atoms';
import { SheetModal } from '@/components/atoms/SheetModal';
import { SheetPanel } from '@/components/atoms/SheetPanel';
import {
  closeNextYear,
  nextYearName,
  useNextYearStore,
  type NextYearAsk,
} from '@/lib/anniversary/nextYear';
import { todayKey } from '@/lib/date';
import { hapticSelect } from '@/lib/haptics';
import { ensureReminderPermission } from '@/lib/reminders';
import { trackStep } from '@/lib/steps';
import { showToast } from '@/lib/toast';
import { cn } from '@/lib/utils';
import { useBucketStore } from '@/store/useBucketStore';

/** '내년 생일에도 할까요?' (루트 레이아웃에 한 번) */
export function NextYearHost() {
  const ask = useNextYearStore((s) => s.ask);
  return (
    <SheetModal visible={ask !== null} onRequestClose={closeNextYear}>
      {ask ? <NextYearSheet key={ask.itemId} ask={ask} /> : null}
    </SheetModal>
  );
}

function NextYearSheet({ ask }: { ask: NextYearAsk }) {
  const insets = useSafeAreaInsets();
  const [link, setLink] = useState(true);
  const name = nextYearName(ask.kind, ask.next.date, todayKey());

  const decide = () => {
    trackStep('next_year', link ? 'linked' : 'plain');
    if (link) {
      useBucketStore.getState().planNextYear(
        ask.itemId,
        {
          id: ask.anniversaryId,
          date: ask.next.date,
          label: ask.next.label,
          added: ask.added,
        },
        ask.remind
      );
      showToast(`${name}에 넣어 뒀어요`);
      if (ask.remind.length > 0) {
        void ensureReminderPermission(true).catch(() => {});
      }
    }
    closeNextYear();
  };

  return (
    <View className="flex-1 justify-end">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="닫기"
        onPress={closeNextYear}
        className="absolute inset-0 bg-black/40"
      />
      <SheetPanel onClose={closeNextYear}>
        <View
          className="gap-5 rounded-t-3xl bg-background px-5 pt-8"
          style={{ paddingBottom: insets.bottom + 12 }}
        >
          <View className="gap-1">
            <Text weight="700" size={20}>
              {name}에도 할까요?
            </Text>
            <Text variant="muted" size={13}>
              {"'매년 하기'로 해 둔 거예요"}
            </Text>
          </View>
          <View className="gap-2" accessibilityRole="radiogroup">
            <Choice
              title={`${name}에 넣기`}
              detail={`${dayjs(ask.next.date).format('YYYY년 M월 D일')} · ${ask.next.label}`}
              selected={link}
              onPress={() => setLink(true)}
            />
            <Choice
              title="날짜 없이 두기"
              detail="지금처럼 한 달 전에 목록에만 올라와요"
              selected={!link}
              onPress={() => setLink(false)}
            />
          </View>
          <Button label="정하기" onPress={decide} />
        </View>
      </SheetPanel>
    </View>
  );
}

function Choice({
  title,
  detail,
  selected,
  onPress,
}: {
  title: string;
  detail: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={() => {
        hapticSelect();
        onPress();
      }}
      className={cn(
        'flex-row items-center gap-3 rounded-2xl border px-4 py-3.5 active:opacity-70',
        selected ? 'border-transparent bg-accent' : 'border-border bg-card'
      )}
    >
      <View className="flex-1 gap-0.5">
        <Text weight="600" size={15}>
          {title}
        </Text>
        <Text variant="muted" size={13}>
          {detail}
        </Text>
      </View>
      {selected ? (
        <Icon as={Check} size={20} strokeWidth={3} className="text-primary" />
      ) : null}
    </Pressable>
  );
}
