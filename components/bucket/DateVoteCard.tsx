import { usePreventRemove } from 'expo-router';
import { CalendarDays, ChevronDown, ChevronUp } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button, Icon, Text } from '@/components/atoms';
import { PersonAvatar } from '@/components/space/PersonAvatar';
import { useDateVotes } from '@/hooks/useDateVotes';
import {
  bestRuns,
  rangeLabels,
  runLabel,
  tallyDays,
  voteDayLabel,
  voterCount,
} from '@/lib/bucket/dateVotes';
import { useDayEdits } from '@/hooks/useDayEdits';
import type { BucketItem, GoalRemind } from '@/lib/bucket/types';
import { todayKey } from '@/lib/date';
import { showAlert } from '@/lib/dialog';
import { showErrorAlert } from '@/lib/errors';
import { hapticSuccess } from '@/lib/haptics';
import { useBucketStore } from '@/store/useBucketStore';
import type { MemberInfo } from '@/store/useMembersStore';
import { useSpaceStore } from '@/store/useSpaceStore';

import { VoteCalendar } from './VoteCalendar';

/** 날을 정할 때 따로 정한 알림이 없으면 */
const DEFAULT_REMIND: GoalRemind[] = ['week', 'day'];
type Props = {
  item: BucketItem;
  spaceId: string;
  /** 지금 공간 인원 */
  memberCount: number;
  /** '하고 싶어요' 누른 사람 수 (2명 이상이면 날짜 정해 보자고 권한다) */
  wantCount: number;
  member: (userId: string) => MemberInfo;
  /** 끌어서 고르는 동안 true (바깥 화면 스크롤을 멈추려고) */
  onDraggingChange?: (dragging: boolean) => void;
};

/**
 * 같이 갈 날 맞추기 (함께 쓰는 공간, 아직 안 한 항목).
 * 각자 되는 날을 누르면 날마다 몇 명 되는지 보이고, 많이 되는 날을 목표 날짜로 정한다.
 */
export function DateVoteCard({
  item,
  spaceId,
  memberCount,
  wantCount,
  member,
  onDraggingChange,
}: Props) {
  const votes = useDateVotes(spaceId);
  // 내 표인지는 계정 id로 본다 (멤버 목록을 아직 못 받았어도 내 날이 진하게 보이게)
  const myId = useSpaceStore((s) => s.userId);
  const isMe = (userId: string) => userId === myId;
  const updateItem = useBucketStore((s) => s.updateItem);
  // 펼침: 직접 바꾸기 전엔 null (아래에서 고른 날이 있으면 펼친다)
  const [openPref, setOpen] = useState<boolean | null>(null);

  const today = todayKey();
  const rows = votes.votesOf(item.id);
  const tally = tallyDays(rows, today);
  const byDay = new Map(tally.map((t) => [t.day, t.users]));
  // 연속되고 되는 사람이 같은 날은 기간으로 묶어서
  const best = bestRuns(tally);
  const voters = voterCount(rows, today);
  const meId = rows.find((r) => isMe(r.user_id))?.user_id;
  /** 내가 고른 날 (오늘부터) */
  const myDays = tally.filter((t) => t.users.some(isMe)).map((t) => t.day);
  const isAll = (n: number) => memberCount >= 2 && n >= memberCount;
  // 고르는 중에 넣은 날·뺀 날 (확인을 눌러야 저장된다)
  const { shownMine, toAdd, toRemove, dirty, changeDays, resetEdits } =
    useDayEdits(myDays);
  const [saving, setSaving] = useState(false);

  const subtitle = (() => {
    if (voters > 0) {
      const top = best[0];
      const allDays = tally.filter((t) => isAll(t.users.length)).length;
      if (allDays > 0)
        return `다 되는 날이 ${allDays}일 있어요 · ${voters}명이 골랐어요`;
      return `${voters}명이 골랐어요 · 가장 많이 되는 날 ${runLabel(top.from, top.to)}`;
    }
    if (item.goal)
      return `정한 날 ${voteDayLabel(item.goal.date)} · 다시 맞춰 볼 수 있어요`;
    if (wantCount >= 2)
      return `하고 싶은 사람이 ${wantCount}명이에요. 날짜 정해 볼까요?`;
    return '되는 날을 고르면 다 같이 되는 날을 찾아 줘요';
  })();
  const nudge = voters === 0 && !item.goal && wantCount >= 2;

  /** 그 기간으로 정한다. 목표 날짜는 하루만 둘 수 있어서 기간이면 시작하는 날로 */
  const decide = (from: string, to: string) => {
    const day = from;
    showAlert(
      `${runLabel(from, to)}로 정할까요?`,
      from === to
        ? '목표 날짜로 정하고, 그 전에 알려 드려요. 고른 날짜 표는 비워져요.'
        : '이 기간을 목표로 정하고, 시작하기 전에 알려 드려요. 고른 날짜 표는 비워져요.',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '이 날로 정하기',
          onPress: () => {
            updateItem(item.id, {
              goal: {
                date: day,
                // 기간으로 정했으면 마지막 날도 (캘린더·날씨·기록 알림에 쓴다)
                until: to > from ? to : null,
                remind: item.goal?.remind.length
                  ? item.goal.remind
                  : DEFAULT_REMIND,
              },
            });
            void votes.clear(item.id);
            hapticSuccess();
            setOpen(false);
          },
        },
      ]
    );
  };

  // 고른 날이 있으면 늘 펼쳐서 블록이 보이게
  const open = openPref ?? tally.length > 0;
  /** 확인: 고른 날을 저장한다 (넣은 날·뺀 날만 서버에) */
  const save = async (): Promise<boolean> => {
    if (!dirty) return true;
    if (saving) return false;
    setSaving(true);
    const added = await votes.setDays(item.id, toAdd, true, memberCount);
    const removed =
      added && (await votes.setDays(item.id, toRemove, false, memberCount));
    setSaving(false);
    if (added && removed) {
      resetEdits();
      hapticSuccess();
      return true;
    }
    showErrorAlert('저장하지 못했어요', null, () => void save());
    return false;
  };

  /** 저장 안 한 날이 있을 때 묻는다: 그대로 있기 / 저장 안 하고 나가기 / 저장하고 나가기 */
  const askUnsaved = (leave: () => void) =>
    showAlert('바꾼 날을 저장할까요?', '저장해야 다른 사람에게 보여요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '나가기',
        style: 'destructive',
        onPress: () => {
          resetEdits();
          leave();
        },
      },
      {
        text: '저장하기',
        onPress: async () => {
          if (await save()) leave();
        },
      },
    ]);

  // 저장 안 하고 항목 화면을 나가려 하면(뒤로·밀어서 닫기) 물어본다
  usePreventRemove(dirty, ({ repeat }) => askUnsaved(repeat));

  /** 접기. 저장 안 한 게 있으면 물어본다 */
  const toggleOpen = () => {
    if (!open || !dirty) {
      setOpen(!open);
      return;
    }
    askUnsaved(() => setOpen(false));
  };

  const hasAll = best.some((t) => isAll(t.users.length));
  const bestDays =
    best.length > 0 ? (
      <View className="gap-2">
        <Text weight="600" size={13} className="text-muted-foreground">
          많이 되는 날
        </Text>
        {best.map((t) => {
          const people = t.users.map(member);
          const all = isAll(t.users.length);
          return (
            <View
              key={t.from}
              className="flex-row items-center gap-2 rounded-xl bg-background px-3 py-2"
            >
              <View className="flex-1 gap-1">
                <Text weight="600" size={14}>
                  {runLabel(t.from, t.to)}
                  {t.length > 1 ? (
                    <Text size={12} className="text-muted-foreground">
                      {` · ${t.length}일`}
                    </Text>
                  ) : null}
                </Text>
                <View className="flex-row items-center gap-1.5">
                  <View className="flex-row">
                    {people.slice(0, 4).map((p, i) => (
                      <View key={i} style={{ marginLeft: i === 0 ? 0 : -6 }}>
                        <PersonAvatar imagePath={p.avatarPath} size={18} />
                      </View>
                    ))}
                  </View>
                  <Text
                    size={12}
                    weight={all ? '700' : '400'}
                    className={all ? 'text-primary' : 'text-muted-foreground'}
                    numberOfLines={1}
                  >
                    {all
                      ? '다 돼요 🎉'
                      : `${people.map((p) => p.name).join(', ')} 돼요`}
                  </Text>
                </View>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${runLabel(t.from, t.to)}로 정하기`}
                onPress={() => decide(t.from, t.to)}
                className="h-9 items-center justify-center rounded-full bg-primary px-3 active:opacity-70"
              >
                <Text
                  weight="600"
                  size={13}
                  className="text-primary-foreground"
                >
                  {t.length > 1 ? '이 기간으로' : '이 날로 정하기'}
                </Text>
              </Pressable>
            </View>
          );
        })}
      </View>
    ) : null;

  return (
    <View className="gap-3 rounded-2xl p-4 bg-accent">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`같이 갈 날, ${subtitle}`}
        onPress={toggleOpen}
        className="flex-row items-center gap-3 active:opacity-70"
      >
        <Icon as={CalendarDays} size={18} className="text-primary" />
        <View className="flex-1 gap-0.5">
          <Text weight="600" size={15}>
            {item.goal && voters === 0 ? '다시 맞춰 보기' : '같이 갈 날 정하기'}
          </Text>
          <Text
            size={12}
            weight={nudge ? '600' : '400'}
            className={nudge ? 'text-primary' : 'text-muted-foreground'}
          >
            {subtitle}
          </Text>
        </View>
        <Icon
          as={open ? ChevronUp : ChevronDown}
          size={18}
          className="text-muted-foreground"
        />
      </Pressable>

      {open ? (
        <View className="gap-3">
          {/* 다 되는 날이 생겼으면 바로 정할 수 있게 달력 위에 */}
          {hasAll ? bestDays : null}
          <Text variant="muted" size={12}>
            {
              '되는 날을 누르거나 꾹 누른 채 끌어 기간을 골라요. 고른 날을 다시 누르면 그 날만 빠져요. 다 고르면 확인을 눌러요. 진한 칸은 나, 연한 칸은 다른 사람이 되는 날이에요.'
            }
          </Text>

          <VoteCalendar
            mine={shownMine}
            othersOn={(day) =>
              (byDay.get(day) ?? []).filter((u) => !isMe(u)).length
            }
            memberCount={memberCount}
            startDay={myDays[0] ?? tally[0]?.day ?? today}
            onChange={changeDays}
            onDraggingChange={onDraggingChange}
          />

          {shownMine.size > 0 ? (
            <Text size={12} className="text-muted-foreground">
              내가 되는 날 · {rangeLabels([...shownMine]).join(', ')}
            </Text>
          ) : null}
          {dirty ? (
            <Text size={12} className="text-primary">
              {[
                toAdd.length ? `넣을 날 ${toAdd.length}일` : '',
                toRemove.length ? `뺄 날 ${toRemove.length}일` : '',
              ]
                .filter(Boolean)
                .join(' · ')}
              {' · 확인을 눌러야 저장돼요'}
            </Text>
          ) : null}

          {dirty ? (
            <View className="flex-row gap-2">
              <Button
                label="취소"
                variant="ghost"
                size="md"
                className="flex-1"
                disabled={saving}
                onPress={() => resetEdits()}
              />
              <Button
                label={saving ? '저장 중…' : '확인'}
                size="md"
                className="flex-1"
                disabled={saving}
                onPress={() => void save()}
              />
            </View>
          ) : null}

          {hasAll ? null : bestDays}
          {meId === undefined && voters > 0 ? (
            <Text size={12} className="text-primary">
              나도 되는 날을 골라 주세요
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
