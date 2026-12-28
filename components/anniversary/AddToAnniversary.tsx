import dayjs from 'dayjs';
import { CalendarHeart, Check, ChevronRight } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Icon, Text } from '@/components/atoms';
import { SheetModal } from '@/components/atoms/SheetModal';
import { SheetPanel } from '@/components/atoms/SheetPanel';
import { ANNIVERSARY_STYLE } from '@/constants/anniversaryStyle';
import { useThemeMode } from '@/contexts/ThemeModeContext';
import { useLinkedAnniversary } from '@/hooks/useLinkedAnniversary';
import { dday } from '@/lib/anniversary/dates';
import {
  anniversaryChoices,
  linkExisting,
  needsMove,
  type AnniversaryChoice,
} from '@/lib/anniversary/link';
import type { Anniversary } from '@/lib/anniversary/types';
import { goalLabel } from '@/lib/bucket/calendarEvent';
import { isResting, type BucketItem } from '@/lib/bucket/types';
import { todayKey } from '@/lib/date';
import { hapticSelect, hapticSuccess } from '@/lib/haptics';
import { ensureReminderPermission } from '@/lib/reminders';
import { trackStep } from '@/lib/steps';
import { showToast } from '@/lib/toast';
import { cn } from '@/lib/utils';
import {
  anniversaryKey,
  useAnniversaryStore,
} from '@/store/useAnniversaryStore';
import { useBucketStore } from '@/store/useBucketStore';

const NO_ANNIVERSARIES: Anniversary[] = [];

/**
 * 항목 화면: 이미 담아 둔 것을 기념일에 넣는다 ('이날 뭐 할까요?'의 반대 방향).
 * 다가오는 기념일이 없거나 이미 이어져 있으면 보이지 않는다
 */
export function AddToAnniversary({ item }: { item: BucketItem }) {
  const spaceId = useBucketStore((s) => s.spaceId);
  const anniversaries = useAnniversaryStore(
    (s) => s.bySpace[anniversaryKey(spaceId)] ?? NO_ANNIVERSARIES
  );
  const linked = useLinkedAnniversary(item);
  const today = todayKey();
  const choices = useMemo(
    () => anniversaryChoices(anniversaries, today),
    [anniversaries, today]
  );
  const [open, setOpen] = useState(false);
  if (item.done || linked || choices.length === 0 || isResting(item, today)) {
    return null;
  }
  return (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        className="flex-row items-center gap-3 rounded-2xl border border-border bg-card p-4 active:opacity-70"
      >
        <Icon as={CalendarHeart} size={18} className="text-primary" />
        <Text weight="600" size={15} className="flex-1">
          기념일에 넣기
        </Text>
        <Icon as={ChevronRight} size={18} className="text-muted-foreground" />
      </Pressable>
      <SheetModal visible={open} onRequestClose={() => setOpen(false)}>
        {open ? (
          <ChoicePanel
            item={item}
            choices={choices}
            today={today}
            onClose={() => setOpen(false)}
          />
        ) : null}
      </SheetModal>
    </>
  );
}

/** '생일', '처음 만난 날 · 3주년' (LinkedAnniversaryCard와 같은 이름) */
const nameOf = ({ anniversary, label }: AnniversaryChoice) =>
  label === anniversary.title ? label : `${anniversary.title} · ${label}`;

const keyOf = (c: AnniversaryChoice) => `${c.anniversary.id}:${c.date}`;

function ChoicePanel({
  item,
  choices,
  today,
  onClose,
}: {
  item: BucketItem;
  choices: AnniversaryChoice[];
  today: string;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { colorScheme } = useThemeMode();
  // 이미 그날로 잡아 둔 기념일이 있으면 그것부터, 없으면 가장 가까운 것
  const [picked, setPicked] = useState(() =>
    keyOf(choices.find((c) => c.date === item.goal?.date) ?? choices[0])
  );
  const [move, setMove] = useState(true);
  const choice = choices.find((c) => keyOf(c) === picked) ?? choices[0];
  const asksMove = needsMove(item.goal, choice.date);

  const save = () => {
    const input = linkExisting(item, choice, move);
    useBucketStore.getState().updateItem(item.id, input);
    trackStep('anniversary_item_linked', choice.anniversary.kind);
    if (input.goal && input.goal.remind.length > 0) {
      void ensureReminderPermission(true).catch(() => {});
    }
    hapticSuccess();
    showToast(`'${choice.label}'에 할 것으로 넣었어요`);
    onClose();
  };

  return (
    <View className="flex-1 justify-end">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="닫기"
        onPress={onClose}
        className="absolute inset-0 bg-black/40"
      />
      <SheetPanel onClose={onClose} handleOnly style={{ maxHeight: '85%' }}>
        <View
          className="shrink gap-4 rounded-t-3xl bg-background px-5 pt-8"
          style={{ paddingBottom: insets.bottom + 12 }}
        >
          <View className="gap-1">
            <Text weight="700" size={20}>
              어느 기념일에 할까요?
            </Text>
            <Text variant="muted" size={13} numberOfLines={1}>
              {item.title}
            </Text>
          </View>
          <ScrollView
            showsVerticalScrollIndicator={false}
            className="shrink"
            contentContainerClassName="gap-1.5"
            accessibilityRole="radiogroup"
          >
            {choices.map((c) => {
              const on = keyOf(c) === picked;
              const { icon, ramp } = ANNIVERSARY_STYLE[c.anniversary.kind];
              const tint = ramp[colorScheme];
              return (
                <Pressable
                  key={keyOf(c)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() => {
                    hapticSelect();
                    setPicked(keyOf(c));
                  }}
                  className={cn(
                    'flex-row items-center gap-3 rounded-2xl px-3.5 py-2.5 active:opacity-70',
                    on && 'bg-accent'
                  )}
                >
                  <View
                    className="h-10 w-10 items-center justify-center rounded-full"
                    style={{ backgroundColor: tint.bg }}
                  >
                    <Icon as={icon} size={18} color={tint.fg} />
                  </View>
                  <View className="flex-1 gap-0.5">
                    <Text weight="600" size={15} numberOfLines={1}>
                      {nameOf(c)}
                    </Text>
                    <Text variant="muted" size={12}>
                      {`${dayjs(c.date).format('YYYY년 M월 D일 (dd)')} · ${dday(c.date, today)}`}
                    </Text>
                  </View>
                  {on ? (
                    <Icon
                      as={Check}
                      size={20}
                      strokeWidth={3}
                      className="text-primary"
                    />
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>
          {/* 다른 날로 잡아 둔 것: 토요일에 미리 하기로 했을 수도 있어서 고르게 한다 */}
          {item.goal && asksMove ? (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: move }}
              onPress={() => {
                hapticSelect();
                setMove(!move);
              }}
              className="flex-row items-center gap-3 rounded-2xl border border-border bg-card px-3.5 py-3 active:opacity-70"
            >
              <View className="flex-1 gap-0.5">
                <Text weight="600" size={15}>
                  목표 날짜도 그날로 옮기기
                </Text>
                <Text variant="muted" size={12}>
                  {`지금은 ${goalLabel(item.goal)}`}
                </Text>
              </View>
              <View
                className={cn(
                  'h-6 w-6 items-center justify-center rounded-lg',
                  move ? 'bg-primary' : 'border-[1.5px] border-muted-foreground'
                )}
              >
                {move ? (
                  <Icon
                    as={Check}
                    size={15}
                    strokeWidth={3}
                    className="text-primary-foreground"
                  />
                ) : null}
              </View>
            </Pressable>
          ) : null}
          <Button label="넣기" onPress={save} />
        </View>
      </SheetPanel>
    </View>
  );
}
