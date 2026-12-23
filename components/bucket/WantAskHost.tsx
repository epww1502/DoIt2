import { usePathname, router } from 'expo-router';
import { X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { AppState, Modal, Pressable, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Icon, Text } from '@/components/atoms';
import { SheetPanel } from '@/components/atoms/SheetPanel';
import { SOFT_SHADOW } from '@/constants/shadow';
import { useDateVotes } from '@/hooks/useDateVotes';
import { useDayEdits } from '@/hooks/useDayEdits';
import { useItemWants } from '@/hooks/useItemWants';
import { rangeLabels, tallyDays } from '@/lib/bucket/dateVotes';
import {
  closeDateSheet,
  closeWantToast,
  flushWants,
  isWantPending,
  openDateSheet,
  useWantAskStore,
  type WantAsk,
} from '@/lib/bucket/wantAsk';
import { todayKey } from '@/lib/date';
import { hapticSuccess } from '@/lib/haptics';
import { useMemberLookup, useMembersStore } from '@/store/useMembersStore';
import { useSpace, useSpaceStore } from '@/store/useSpaceStore';

import { VoteCalendar } from './VoteCalendar';

/** 떠 있는 탭바(항목 화면에서는 아래 버튼)의 바로 위 */
const ABOVE_BOTTOM = 86;

/** '하고 싶어요'를 누른 뒤의 토스트와 되는 날 고르는 창 (루트 레이아웃에 한 번) */
export function WantAskHost() {
  const toast = useWantAskStore((s) => s.toast);
  const sheet = useWantAskStore((s) => s.sheet);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') flushWants();
    });
    return () => sub.remove();
  }, []);

  return (
    <>
      {toast ? <WantToast key={toast.itemId} ask={toast} /> : null}
      <Modal
        visible={sheet !== null}
        transparent
        animationType="fade"
        onRequestClose={closeDateSheet}
        statusBarTranslucent
        navigationBarTranslucent
      >
        {sheet ? <DateSheet key={sheet.itemId} ask={sheet} /> : null}
      </Modal>
    </>
  );
}

function WantToast({ ask }: { ask: WantAsk }) {
  const insets = useSafeAreaInsets();
  const title =
    ask.title.length > 14 ? `${ask.title.slice(0, 14)}…` : ask.title;
  return (
    <View
      pointerEvents="box-none"
      className="absolute inset-x-4"
      style={{ bottom: insets.bottom + ABOVE_BOTTOM }}
    >
      <Animated.View entering={FadeInDown} exiting={FadeOutDown}>
        <View
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          className="flex-row items-center gap-2 rounded-3xl py-3 pl-5 pr-2 bg-foreground"
          style={SOFT_SHADOW}
        >
          <View className="flex-1">
            <Text weight="700" size={14} className="text-background">
              {ask.everyone
                ? `'${title}' 모두 하고 싶어해요!`
                : `'${title}' 하고 싶어요를 눌렀어요`}
            </Text>
            <Text size={13} className="text-background">
              날짜를 정해 볼까요?
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => openDateSheet(ask)}
            className="h-10 justify-center rounded-full bg-primary px-4 active:opacity-70"
          >
            <Text weight="700" size={13} className="text-primary-foreground">
              날짜 정하기
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="닫기"
            hitSlop={8}
            onPress={closeWantToast}
            className="h-10 w-8 items-center justify-center"
          >
            <Icon as={X} size={16} className="text-background" />
          </Pressable>
        </View>
      </Animated.View>
    </View>
  );
}

function DateSheet({ ask }: { ask: WantAsk }) {
  const { spaceId, itemId, title } = ask;
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const votes = useDateVotes(spaceId);
  const wants = useItemWants(spaceId);
  const member = useMemberLookup(spaceId);
  const members = useMembersStore((s) => s.bySpace[spaceId]?.members);
  const memberCount = useSpace(spaceId)?.memberCount ?? 1;
  const myId = useSpaceStore((s) => s.userId);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const today = todayKey();
  const tally = tallyDays(votes.votesOf(itemId), today);
  const byDay = new Map(tally.map((t) => [t.day, t.users]));
  const myDays = tally
    .filter((t) => t.users.some((u) => u === myId))
    .map((t) => t.day);
  const { shownMine, toAdd, toRemove, dirty, changeDays } = useDayEdits(myDays);

  const others = (members ?? []).filter((m) => !m.is_me);
  const partner = others.length === 1 ? member(others[0].user_id).name : null;
  // 상대가 먼저 하고 싶다고 했으면 누구인지 (알림을 눌러 들어왔을 때)
  const wanters = wants
    .wantersOf(itemId)
    .filter((u) => u !== myId)
    .map((u) => member(u).name);

  const save = async () => {
    if (saving) return;
    setSaving(true);
    setFailed(false);
    const ok =
      (await votes.setDays(itemId, toAdd, true, memberCount)) &&
      (await votes.setDays(itemId, toRemove, false, memberCount));
    if (!ok) {
      // 창 위에 팝업을 또 띄우면 아이폰에서 안 뜰 수 있어서 여기에 적는다
      setSaving(false);
      setFailed(true);
      return;
    }
    // 되는 날을 골랐으면 나도 하고 싶은 것
    if (shownMine.size > 0 && !wants.wantedByMe(itemId)) {
      void wants.toggle(itemId, true);
    }
    hapticSuccess();
    closeDateSheet();
    // 모두 되는 날이 생겼으면 항목 화면에서 바로 정할 수 있게
    const matched = [...shownMine].some(
      (day) =>
        new Set([...(byDay.get(day) ?? []), myId]).size >= memberCount &&
        memberCount >= 2
    );
    if (matched && !pathname.startsWith('/item/')) {
      router.push({ pathname: '/item/[id]', params: { id: itemId } });
    }
  };

  return (
    <View className="flex-1 justify-end">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="닫기"
        onPress={closeDateSheet}
        className="absolute inset-0 bg-black/40"
      />
      <SheetPanel onClose={closeDateSheet} handleOnly>
        <View
          className="gap-4 rounded-t-3xl bg-background px-5 pt-6"
          style={{ paddingBottom: insets.bottom + 12 }}
        >
          <View className="gap-1">
            <Text weight="700" size={20}>
              언제가 좋아요?
            </Text>
            <Text variant="muted" size={13} numberOfLines={1}>
              {wanters.length > 0
                ? `${title} · ${wanters.join(', ')}님도 하고 싶어해요`
                : title}
            </Text>
          </View>
          <VoteCalendar
            mine={shownMine}
            othersOn={(day) =>
              (byDay.get(day) ?? []).filter((u) => u !== myId).length
            }
            memberCount={memberCount}
            startDay={myDays[0] ?? tally[0]?.day ?? today}
            onChange={changeDays}
          />
          <Text
            size={13}
            className={
              failed ? 'text-destructive' : 'text-center text-muted-foreground'
            }
          >
            {failed
              ? '저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.'
              : shownMine.size > 0
                ? rangeLabels([...shownMine]).join(', ')
                : '되는 날을 모두 눌러요. 꾹 누른 채 끌면 여러 날을 골라요'}
          </Text>
          <View className="gap-1">
            <Button
              label={
                saving
                  ? '보내는 중…'
                  : !isWantPending(itemId)
                    ? '이 날 돼요'
                    : partner
                      ? `${partner}님에게 물어보기`
                      : '모두에게 물어보기'
              }
              disabled={!dirty || saving}
              onPress={() => void save()}
            />
            <Button
              label="날짜는 아직 몰라요"
              variant="ghost"
              size="md"
              disabled={saving}
              onPress={closeDateSheet}
            />
          </View>
        </View>
      </SheetPanel>
    </View>
  );
}
