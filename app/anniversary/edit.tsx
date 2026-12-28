import dayjs from 'dayjs';
import { router, useLocalSearchParams } from 'expo-router';
import {
  CalendarDays,
  ChevronRight,
  Mail,
  Share2,
  Sparkles,
  type LucideIcon,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LinkedItems } from '@/components/anniversary/LinkedItems';
import { PastRecordList } from '@/components/anniversary/PastRecordList';
import { RuleField } from '@/components/anniversary/RuleField';
import {
  AppSwitch,
  Button,
  Chip,
  Icon,
  NavBar,
  Text,
  TextField,
} from '@/components/atoms';
import { BottomBar } from '@/components/bucket/BottomBar';
import { DatePickerSheet } from '@/components/bucket/DatePickerSheet';
import { EmptyState } from '@/components/bucket/EmptyState';
import { FieldLabel } from '@/components/bucket/FieldLabel';
import { enterSpaceOf } from '@/hooks/useAllSpaces';
import { useKeyboardAwareForm } from '@/hooks/useKeyboardHeight';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import {
  dayLabel,
  dday,
  defaultRules,
  moveRules,
  titleOf,
  upcomingDates,
} from '@/lib/anniversary/dates';
import {
  followAnniversary,
  isPlannedFor,
  removableWith,
} from '@/lib/anniversary/link';
import { lunarLabel, toLunar } from '@/lib/anniversary/lunar';
import { pastRecords } from '@/lib/anniversary/past';
import {
  ANNIVERSARY_KINDS,
  ANNIVERSARY_META,
  MAX_ANNIVERSARY_TITLE,
  REMIND_LABEL,
  REMIND_ORDER,
  type Anniversary,
  type AnniversaryKind,
  type AnniversaryRule,
} from '@/lib/anniversary/types';
import type { BucketItem, GoalRemind } from '@/lib/bucket/types';
import { todayKey } from '@/lib/date';
import { showAlert } from '@/lib/dialog';
import { ensureReminderPermission } from '@/lib/reminders';
import { showToast } from '@/lib/toast';
import {
  anniversaryKey,
  useAnniversaryStore,
} from '@/store/useAnniversaryStore';
import { LOCAL_KEY, useBucketStore } from '@/store/useBucketStore';
import { useLetterStore } from '@/store/useLetterStore';
import { useSpace } from '@/store/useSpaceStore';

const MAX_DATE = '2099-12-31';
const NO_ITEMS: Anniversary[] = [];
const NO_TODO: BucketItem[] = [];

/** 기념일 추가 2(kind)이자 고치기(id, space) */
export default function EditAnniversaryScreen() {
  const params = useLocalSearchParams<{
    kind?: string;
    id?: string;
    /** 고칠 것이 있는 공간 (LOCAL_KEY면 '나만 보기') */
    space?: string;
  }>();
  // 여는 순간의 것으로 시작한다 (쓰는 사이 상대가 고쳐도 쓰던 내용이 바뀌지 않게)
  const [target] = useState(() => {
    const spaceId = params.space
      ? params.space === LOCAL_KEY
        ? null
        : params.space
      : useBucketStore.getState().spaceId;
    const list =
      useAnniversaryStore.getState().bySpace[anniversaryKey(spaceId)];
    return { spaceId, editing: list?.find((a) => a.id === params.id) };
  });
  if (params.id && !target.editing) {
    return (
      <SafeAreaView edges={['top']} className="flex-1 bg-background">
        <NavBar title="기념일" />
        <EmptyState
          title="지워진 기념일이에요"
          description="같은 공간 사람이 지웠을 수 있어요."
        />
      </SafeAreaView>
    );
  }
  const kind =
    target.editing?.kind ??
    ANNIVERSARY_KINDS.find((k) => k === params.kind) ??
    'custom';
  return <AnniversaryForm kind={kind} {...target} />;
}

function AnniversaryForm({
  kind,
  spaceId,
  editing,
}: {
  kind: AnniversaryKind;
  spaceId: string | null;
  editing?: Anniversary;
}) {
  const meta = ANNIVERSARY_META[kind];
  const today = todayKey();
  const { keyboardHeight, scrollRef, onScroll } = useKeyboardAwareForm();
  const space = useSpace(spaceId);
  const shared = !!space && !space.is_personal;
  const siblings = useAnniversaryStore(
    (s) => s.bySpace[anniversaryKey(spaceId)] ?? NO_ITEMS
  );
  const pinnedOther = siblings.find((a) => a.pinned && a.id !== editing?.id);

  const [title, setTitle] = useState(editing?.title ?? meta.defaultTitle ?? '');
  const [date, setDate] = useState(editing?.date ?? today);
  const [rules, setRules] = useState<AnniversaryRule[]>(
    () => editing?.rules ?? defaultRules(kind, today)
  );
  const [remind, setRemind] = useState<GoalRemind[]>(
    // 자주 돌아오는 모임은 7일 전까지 알리면 많다
    editing?.remind ?? (kind === 'meet' ? ['day', 'morning'] : REMIND_ORDER)
  );
  const [pinned, setPinned] = useState(
    () => editing?.pinned ?? (kind === 'couple' && !pinnedOther)
  );
  const [picking, setPicking] = useState(false);
  // 생일만 음력으로 챙길 수 있다. date는 늘 양력(실제 태어난 날)
  const lunar = rules.some((r) => r.type === 'lunar');
  const born = lunar ? toLunar(date) : null;
  const [saving, setSaving] = useState(false);

  const form = JSON.stringify({ title, date, rules, remind, pinned });
  const [initialForm] = useState(form);
  const leave = useLeaveGuard({
    dirty: form !== initialForm,
    saving,
    onDiscard: () => {},
    // 새로 담았으면 종류 고르는 화면까지 닫는다
    exit: () => {
      // 위젯으로 바로 열었으면 뒤에 화면이 없다
      if (router.canDismiss()) router.dismiss(editing ? 1 : 2);
      else router.replace('/');
    },
  });

  const items = useBucketStore((s) => s.items);
  const currentSpace = useBucketStore((s) => s.spaceId);
  // 지난 기념일에 한 것 (저장된 날짜로. 이 공간 것일 때만 그 공간 기록에서 찾는다)
  const past = useMemo(
    () =>
      editing && spaceId === currentSpace
        ? pastRecords(editing, items, today)
        : [],
    [editing, spaceId, currentSpace, items, today]
  );
  // 이 기념일에 하기로 한 것 (연결한 것과, 다음 그날로 날짜를 잡아 둔 것)
  const spaceItems = useBucketStore((s) =>
    s.spaceId === spaceId ? s.items : (s.cache[spaceId ?? LOCAL_KEY] ?? NO_TODO)
  );
  const nextDay = editing ? upcomingDates(editing, today, 1)[0] : undefined;
  const spaceParam = spaceId ?? LOCAL_KEY;
  const alive = new Set(siblings.map((a) => a.id));
  const planned = editing
    ? spaceItems.filter(
        (it) =>
          (!it.done && it.anniversary?.id === editing.id) ||
          (nextDay && isPlannedFor(it, editing.id, nextDay.date, alive))
      )
    : [];

  const name = titleOf(kind, title);
  const preview = upcomingDates(
    { kind, title: name || meta.label, date, rules },
    today,
    3
  );

  const save = async () => {
    if (!name || saving) return;
    setSaving(true);
    try {
      await useAnniversaryStore
        .getState()
        .save(
          spaceId,
          { kind, title: name, date, rules, remind, pinned },
          editing?.id
        );
    } catch {
      setSaving(false);
      showAlert('저장하지 못했어요', '연결을 확인하고 다시 눌러 주세요.');
      return;
    }
    if (editing) {
      const moves = followAnniversary(
        spaceItems,
        editing,
        { kind, title: name, date, rules },
        today
      );
      if (moves.length > 0) {
        enterSpaceOf(spaceId);
        useBucketStore.getState().followAnniversary(moves);
        const moved = moves.filter(
          (m) =>
            m.goal?.date !== spaceItems.find((it) => it.id === m.id)?.goal?.date
        ).length;
        if (moved > 0) showToast(`할 것 ${moved}개의 날짜도 같이 옮겼어요`);
      }
    }
    if (remind.length > 0) {
      void ensureReminderPermission(true).catch(() => {});
    }
    leave();
  };

  /** 기념일을 먼저 지우고, 지워졌을 때만 같이 담은 것을 휴지통으로 옮긴다 */
  const remove = async (withItems: string[]) => {
    setSaving(true);
    try {
      await useAnniversaryStore.getState().remove(spaceId, editing!.id);
    } catch {
      setSaving(false);
      showAlert('지우지 못했어요', '연결을 확인하고 다시 해 주세요.');
      return;
    }
    useLetterStore.getState().dropDraft(editing!.id);
    if (withItems.length > 0) {
      // 지우기는 지금 보고 있는 공간의 목록에서 한다
      enterSpaceOf(spaceId);
      useBucketStore.getState().removeItems(withItems);
      showToast(`할 것 ${withItems.length}개는 휴지통에 있어요`, {
        label: '보기',
        onPress: () => router.push('/trash'),
      });
    }
    leave();
  };

  const confirmRemove = () => {
    const ids = removableWith(spaceItems, editing!.id).map((it) => it.id);
    const title = `'${editing!.title}' 기념일을 지울까요?`;
    // 써 둔 편지가 있는지와 상관없이 늘 같은 말을 한다 (있다는 것을 알리지 않게)
    const letters = shared ? ' 주고받은 편지도 같이 지워져요.' : '';
    if (ids.length === 0) {
      showAlert(title, `휴지통에 남지 않고 바로 지워져요.${letters}`, [
        { text: '취소', style: 'cancel' },
        { text: '지우기', style: 'destructive', onPress: () => remove([]) },
      ]);
      return;
    }
    showAlert(
      title,
      `이 기념일에 하려고 담은 것 중 아직 안 한 ${ids.length}개도 같이 지울 수 있어요. 같이 지운 것은 휴지통에 48시간 남아요. 기념일은 휴지통 없이 바로 지워지고, 해낸 기록은 그대로 있어요.${letters}`,
      [
        { text: '취소', style: 'cancel' },
        {
          text: '기념일만 지우기',
          style: 'destructive',
          onPress: () => remove([]),
        },
        {
          text: `할 것 ${ids.length}개도 같이 지우기`,
          style: 'destructive',
          onPress: () => remove(ids),
        },
      ]
    );
  };

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-background">
      <NavBar title={editing ? `${meta.label} 수정` : meta.label} />
      <View className="flex-1" style={{ paddingBottom: keyboardHeight }}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          ref={scrollRef}
          onScroll={onScroll}
          scrollEventThrottle={16}
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="gap-6 px-5 pb-8 pt-2"
        >
          {editing ? (
            <View className="flex-row gap-2">
              {nextDay ? (
                <QuickAction
                  icon={Sparkles}
                  label={`${nextDay.label} 뭐 할까요?`}
                  onPress={() => {
                    enterSpaceOf(spaceId);
                    router.push({
                      pathname: '/anniversary/plan',
                      params: {
                        day: nextDay.date,
                        id: editing.id,
                        space: spaceParam,
                      },
                    });
                  }}
                />
              ) : null}
              <QuickAction
                icon={Share2}
                label="자랑 카드"
                onPress={() =>
                  router.push({
                    pathname: '/anniversary/share',
                    params: { id: editing.id, space: spaceParam },
                  })
                }
              />
            </View>
          ) : null}

          {planned.length > 0 ? (
            <View>
              <FieldLabel>하기로 한 것</FieldLabel>
              <LinkedItems items={planned} spaceId={spaceId} />
            </View>
          ) : null}

          {/* 써 둔 편지가 있어도 똑같이 보인다 (옆 사람이 같이 볼 수 있다) */}
          {editing && shared ? (
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                router.push({
                  pathname: '/anniversary/letters',
                  params: { id: editing.id, space: spaceParam },
                })
              }
              className="-my-2 h-12 flex-row items-center gap-2.5 px-1 active:opacity-60"
            >
              <Icon as={Mail} size={18} className="text-muted-foreground" />
              <Text size={15} className="flex-1 text-muted-foreground">
                편지
              </Text>
              <Icon
                as={ChevronRight}
                size={18}
                className="text-muted-foreground"
              />
            </Pressable>
          ) : null}

          {/* 사귄 날은 이름이 따로 필요 없다 */}
          {kind !== 'couple' ? (
            <View>
              <FieldLabel>이름</FieldLabel>
              <TextField
                value={title}
                onChangeText={setTitle}
                placeholder={meta.placeholder}
                maxLength={MAX_ANNIVERSARY_TITLE}
              />
            </View>
          ) : null}

          <View>
            <FieldLabel>{meta.dateLabel}</FieldLabel>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${meta.dateLabel} 고르기, ${
                born
                  ? lunarLabel(born, true)
                  : dayjs(date).format('YYYY년 M월 D일')
              }`}
              onPress={() => setPicking(true)}
              className="h-12 flex-row items-center justify-between rounded-xl border border-input bg-card px-4 active:opacity-70"
            >
              <Text weight="500" size={16}>
                {born
                  ? lunarLabel(born, true)
                  : dayjs(date).format('YYYY년 M월 D일 (dd)')}
              </Text>
              <Icon
                as={CalendarDays}
                size={18}
                className="text-muted-foreground"
              />
            </Pressable>
            {born ? (
              <View className="mt-2">
                <Text variant="muted" size={12}>
                  {`양력으로는 ${dayjs(date).format('YYYY년 M월 D일')}. 해마다 날짜가 바뀌어요`}
                </Text>
              </View>
            ) : null}
          </View>

          {lunar ? null : (
            <View>
              <FieldLabel>{kind === 'couple' ? '챙길 날' : '반복'}</FieldLabel>
              <RuleField
                kind={kind}
                date={date}
                value={rules}
                onChange={setRules}
              />
            </View>
          )}

          <View>
            <FieldLabel>다가오는 날</FieldLabel>
            <View className="gap-2.5 rounded-2xl p-4 bg-accent">
              {preview.length === 0 ? (
                <Text variant="muted" size={13}>
                  지난 날이에요. 며칠 지났는지 D+로 세요.
                </Text>
              ) : (
                preview.map((day) => (
                  <View key={day.date} className="flex-row items-center gap-2">
                    <Text
                      weight="600"
                      size={15}
                      numberOfLines={1}
                      className="shrink"
                    >
                      {day.label}
                    </Text>
                    <Text variant="muted" size={13} className="flex-1">
                      {dayLabel(day.date, today)}
                    </Text>
                    <View className="rounded-full bg-background px-2.5 py-1">
                      <Text weight="600" size={12} className="text-primary">
                        {dday(day.date, today)}
                      </Text>
                    </View>
                  </View>
                ))
              )}
            </View>
          </View>

          {past.length > 0 ? (
            <View>
              <FieldLabel>지난 기념일에 한 것</FieldLabel>
              <PastRecordList records={past} />
            </View>
          ) : null}

          <View>
            <FieldLabel>알림</FieldLabel>
            <View className="flex-row flex-wrap gap-2">
              {REMIND_ORDER.map((key) => (
                <Chip
                  key={key}
                  label={REMIND_LABEL[key]}
                  selected={remind.includes(key)}
                  onPress={() =>
                    setRemind(
                      REMIND_ORDER.filter((k) =>
                        k === key ? !remind.includes(k) : remind.includes(k)
                      )
                    )
                  }
                />
              ))}
            </View>
          </View>

          <View className="flex-row items-center gap-3">
            <View className="flex-1 gap-0.5">
              <Text weight="600" size={15}>
                목록 맨 위에 보이기
              </Text>
              <Text variant="muted" size={12}>
                {pinnedOther
                  ? `지금은 '${pinnedOther.title}' 기념일이 보여요. 켜면 바뀌어요`
                  : '하나만 고를 수 있어요'}
              </Text>
            </View>
            <AppSwitch
              accessibilityLabel="목록 맨 위에 보이기"
              value={pinned}
              onValueChange={setPinned}
            />
          </View>

          <Text variant="muted" size={12}>
            {space
              ? space.is_personal
                ? `'${space.name}' 공간에 저장돼요`
                : `'${space.name}' 공간 사람 모두에게 보이고, 누구나 고칠 수 있어요`
              : '나만 볼 수 있어요. 서버에 연결되면 저절로 저장돼요'}
          </Text>

          {editing ? (
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={confirmRemove}
              className="self-center px-3 py-2 active:opacity-60"
            >
              <Text weight="600" size={14} className="text-destructive">
                이 기념일 지우기
              </Text>
            </Pressable>
          ) : null}
        </ScrollView>
        <BottomBar>
          <Button
            label={saving ? '저장하는 중…' : '저장하기'}
            disabled={!name || saving}
            onPress={() => void save()}
          />
        </BottomBar>
      </View>
      <DatePickerSheet
        visible={picking}
        value={date}
        // 사귄 날과 태어난 날은 지난 날만
        maxDate={kind === 'couple' || kind === 'birthday' ? today : MAX_DATE}
        onChange={(next) => {
          setRules(moveRules(rules, date, next));
          setDate(next);
        }}
        // 생일은 양력·음력 중에 고른다 (음력이면 해마다 양력 날짜가 바뀐다)
        lunar={lunar}
        onCalendarSelect={
          kind === 'birthday'
            ? (next, isLunar) => {
                setRules(
                  isLunar
                    ? [{ type: 'lunar' }]
                    : lunar
                      ? [{ type: 'year' }]
                      : moveRules(rules, date, next)
                );
                setDate(next);
              }
            : undefined
        }
        onClose={() => setPicking(false)}
      />
    </SafeAreaView>
  );
}

/** 기념일 화면 위의 바로가기 버튼 */
function QuickAction({
  icon,
  label,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className="h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-full px-3 bg-accent active:opacity-70"
    >
      <Icon as={icon} size={16} className="text-primary" />
      <Text
        weight="600"
        size={14}
        numberOfLines={1}
        className="shrink text-primary"
      >
        {label}
      </Text>
    </Pressable>
  );
}
