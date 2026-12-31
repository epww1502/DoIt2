import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NavBar } from '@/components/atoms';
import { EmptyState } from '@/components/bucket/EmptyState';
import type { FacePerson } from '@/components/space/Faces';
import { WeekendPick } from '@/components/weekend/WeekendPick';
import {
  WeekendResult,
  type WeekendChoice,
} from '@/components/weekend/WeekendResult';
import { soloRestKey } from '@/components/weekend/WeekendRow';
import { useItemWants } from '@/hooks/useItemWants';
import { useMemberCount } from '@/hooks/useMemberCount';
import { useSpacePeople } from '@/hooks/useSpacePeople';
import { useWeekend } from '@/hooks/useWeekend';
import { useWeekendWeather } from '@/hooks/useWeekendWeather';
import { DEFAULT_GOAL_REMIND, type BucketItem } from '@/lib/bucket/types';
import {
  currentCandidates,
  dayName,
  matchTitle,
  pickCandidates,
  plannedOn,
  type Weekend,
  weekendMatches,
  weekendOf,
  weekendPool,
  weekendReason,
  withParticle,
} from '@/lib/bucket/weekend';
import { showAlert } from '@/lib/dialog';
import { todayKey } from '@/lib/date';
import { hapticSuccess } from '@/lib/haptics';
import { ensureReminderPermission } from '@/lib/reminders';
import { trackStep } from '@/lib/steps';
import { showToast } from '@/lib/toast';
import { useBucketStore } from '@/store/useBucketStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useSpaceStore } from '@/store/useSpaceStore';

const leave = () => {
  if (router.canGoBack()) router.back();
  else router.replace('/');
};
const FAILED = '저장하지 못했어요. 인터넷을 확인하고 다시 해 주세요';

/** 그날을 목표 날짜로 넣는다. 다가오는 일정에 보이고, 같은 공간 사람에게는 '날짜를 정했어요' 알림이 간다 */
function decide(item: BucketItem, day: string) {
  useBucketStore.getState().updateItem(item.id, {
    goal: {
      date: day,
      remind: item.goal?.remind.length ? item.goal.remind : DEFAULT_GOAL_REMIND,
    },
  });
  trackStep('weekend_decided');
  void ensureReminderPermission(true).catch(() => {});
  hapticSuccess();
  showToast(`${dayName(day)}로 정했어요. 다가오는 일정에 넣었어요~`);
  leave();
}

/**
 * 이번 주말 같이 고르기. 지금 보고 있는 공간의 것을 연다.
 * 함께 쓰는 공간이면 각자 고른 뒤 겹친 것을 보고, 혼자면 하나 골라 바로 날을 정한다
 */
export default function WeekendScreen() {
  const spaceId = useBucketStore((s) => s.spaceId);
  const members = useMemberCount(spaceId);
  const today = todayKey();
  const weekend = useMemo(() => weekendOf(today), [today]);
  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-background">
      <NavBar />
      {!weekend.open ? (
        <EmptyState
          title="지난 주말은 끝났어요"
          description={
            '목요일이 되면 다음 주말에 할 것을\n다시 골라 볼 수 있어요~'
          }
          actionLabel="목록으로"
          onAction={leave}
        />
      ) : members === null ? (
        <Loading />
      ) : members >= 2 && spaceId ? (
        <SharedWeekend key={spaceId} spaceId={spaceId} weekend={weekend} />
      ) : (
        <SoloWeekend
          key={spaceId ?? 'local'}
          spaceId={spaceId}
          weekend={weekend}
        />
      )}
    </SafeAreaView>
  );
}

function Loading() {
  return (
    <View className="flex-1 items-center justify-center">
      <ActivityIndicator />
    </View>
  );
}

function NothingToPick() {
  return (
    <EmptyState
      title="고를 게 아직 없어요"
      description="하고 싶은 걸 담아 두면 주말마다 같이 골라 볼 수 있어요~"
      actionLabel="담으러 가기"
      onAction={() => router.replace('/item/new')}
    />
  );
}

function SharedWeekend({
  spaceId,
  weekend,
}: {
  spaceId: string;
  weekend: Weekend;
}) {
  const { saturday } = weekend;
  const items = useBucketStore((s) => s.items);
  const me = useSpaceStore((s) => s.userId);
  const people = useSpacePeople(spaceId);
  const { countOf } = useItemWants(spaceId);
  const { status, state, start, add, pick, rest, reload } = useWeekend(
    spaceId,
    saturday
  );
  /** 저장하기 전에 누른 것. 다시 고르기가 시작되면(차례가 바뀌면) 버린다 */
  const [draft, setDraft] = useState<{ round: number; ids: string[] } | null>(
    null
  );
  const [saving, setSaving] = useState(false);
  /** 셋 이상일 때: 다 고르기 전에 지금까지 결과를 본다 */
  const [early, setEarly] = useState(false);

  const byId = useMemo(() => new Map(items.map((it) => [it.id, it])), [items]);
  const candidates = useMemo(
    () =>
      state
        ? currentCandidates(state).flatMap((c) => {
            const it = byId.get(c.itemId);
            return it && (!it.done || plannedOn(it, saturday)) ? [it] : [];
          })
        : [],
    [state, byId, saturday]
  );
  const weather = useWeekendWeather(candidates, weekend);

  // 아무도 안 열었으면 내가 후보를 내놓는다
  const canStart =
    status === 'ready' && !state && weekendPool(items, saturday).length > 0;
  useEffect(() => {
    if (canStart) void start(1);
    // start는 그릴 때마다 새로 만들어진다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canStart]);
  // 방금 다른 사람이 담아 넣은 것이라 아직 이 폰에 없다
  const missing = state?.candidates.some((c) => !byId.has(c.itemId)) ?? false;
  useEffect(() => {
    if (missing) {
      void useBucketStore
        .getState()
        .pull()
        .catch(() => {});
    }
  }, [missing]);

  if (status === 'loading') return <Loading />;
  if (status === 'off') {
    return (
      <EmptyState
        title="지금은 고를 수 없어요"
        description="잠시 뒤에 다시 열어 주세요."
        actionLabel="목록으로"
        onAction={leave}
      />
    );
  }
  if (status === 'error') {
    return (
      <EmptyState
        title="불러오지 못했어요"
        description="인터넷 연결을 확인하고 다시 해 주세요."
        actionLabel="다시 해 보기"
        onAction={() => void reload()}
      />
    );
  }
  if (!state) return canStart ? <Loading /> : <NothingToPick />;

  const planned = candidates.find((it) => plannedOn(it, saturday));
  if (planned) return <Planned item={planned} weekend={weekend} />;

  if (state.resting) {
    return (
      <EmptyState
        title="이번 주말은 쉬기로 했어요"
        description="마음이 바뀌면 다시 골라도 돼요~"
        actionLabel="다시 고를래요"
        onAction={() =>
          void rest(false).then((ok) => {
            if (!ok) showToast(FAILED);
          })
        }
        secondaryLabel="목록으로"
        onSecondary={leave}
      />
    );
  }

  const person = (id: string) => people.find((p) => p.id === id);
  const faces = (ids: string[]) =>
    ids.flatMap((id) => person(id) ?? []).sort((a, b) => +b.isMe - +a.isMe);
  const others = state.pickers.filter((id) => id !== me);
  const picked = !!me && state.pickers.includes(me);
  // 멤버를 아직 못 받았으면 다 골랐는지 알 수 없다
  const left = people.filter((p) => !state.pickers.includes(p.id));
  const all = people.length > 0 && left.length === 0;

  const restNow = () =>
    void rest(true).then((ok) => {
      if (!ok) return showToast(FAILED);
      trackStep('weekend_rest');
      showToast('이번 주말은 푹 쉬어요~');
      leave();
    });
  // 내가 쉬면 같이 고르던 사람에게서도 사라진다
  const doRest = () =>
    showAlert(
      '이번 주말은 쉴까요?',
      '같이 고르던 사람에게도 쉬는 것으로 보여요.',
      [
        { text: '취소', style: 'cancel' },
        { text: '쉴래요', onPress: restNow },
      ]
    );

  if (picked && (all || early)) {
    const choices: WeekendChoice[] = weekendMatches(state).flatMap((m) => {
      const item = byId.get(m.itemId);
      return item
        ? [
            {
              item,
              people: faces(m.userIds),
              title: matchTitle(m.userIds.length, people.length),
            },
          ]
        : [];
    });
    if (choices.length > 0) {
      return (
        <WeekendResult
          key={state.round}
          weekend={weekend}
          choices={choices}
          weather={weather}
          celebrate
          onDecide={decide}
          onRest={doRest}
        />
      );
    }
    return (
      <NoMatch
        people={faces(state.pickers)}
        titlesOf={(id) =>
          state.picks.flatMap((p) =>
            p.userId === id ? (byId.get(p.itemId)?.title ?? []) : []
          )
        }
        onAgain={async () => {
          setEarly(false);
          if (!(await start(state.round + 1))) showToast(FAILED);
        }}
        onRest={doRest}
      />
    );
  }

  const mine = state.picks.flatMap((p) => (p.userId === me ? p.itemId : []));
  const alive = new Set(candidates.map((it) => it.id));
  const chosen = (draft?.round === state.round ? draft.ids : mine).filter(
    (id) => alive.has(id)
  );
  const same =
    chosen.length === mine.length && chosen.every((id) => mine.includes(id));

  const save = async () => {
    if (saving) return;
    setSaving(true);
    const next = await pick(chosen);
    setSaving(false);
    if (!next) return showToast(FAILED);
    hapticSuccess();
    setDraft(null);
    trackStep('weekend_picked', String(chosen.length));
  };

  const note = picked
    ? left.length === 1
      ? `${withParticle(left[0].name, '이', '가')} 고르면 결과가 열려요. 알려 드릴게요~`
      : '모두 고르면 결과가 열려요. 알려 드릴게요~'
    : others.length === 1
      ? `${withParticle(person(others[0])?.name ?? '멤버', '은', '는')} 골랐어요. 나도 고르면 결과가 열려요`
      : others.length > 1
        ? `${others.length}명이 골랐어요. 무엇을 골랐는지는 나도 고르면 보여요`
        : '무엇을 골랐는지는 서로 다 고른 뒤에 보여요';
  const canPeek = picked && same && !all && state.pickers.length >= 2;

  return (
    <WeekendPick
      weekend={weekend}
      candidates={candidates}
      reasonOf={(it) => {
        const by = state.candidates.find((c) => c.itemId === it.id)?.addedBy;
        const who = by && person(by);
        return weekendReason(it, {
          today: todayKey(),
          wantCount: countOf(it.id),
          memberCount: people.length,
          addedBy: who
            ? who.isMe
              ? '내가'
              : withParticle(who.name, '이', '가')
            : null,
          weather: weather[it.id],
        });
      }}
      selected={new Set(chosen)}
      onToggle={(it) =>
        setDraft({
          round: state.round,
          ids: chosen.includes(it.id)
            ? chosen.filter((id) => id !== it.id)
            : [...chosen, it.id],
        })
      }
      items={items}
      seen={state.candidates.map((c) => c.itemId)}
      onMore={async () => {
        if (!(await add())) showToast(FAILED);
      }}
      onAddOwn={async (it) => {
        // 직접 넣은 것은 하고 싶은 것이니 골라 둔다
        if (!(await add([it.id]))) return showToast(FAILED);
        setDraft({ round: state.round, ids: [...chosen, it.id] });
      }}
      shared
      note={note}
      faces={faces(picked ? state.pickers : others)}
      button={
        canPeek
          ? {
              label: '지금까지 결과 보기',
              disabled: false,
              onPress: () => setEarly(true),
            }
          : picked && same
            ? { label: '골랐어요', disabled: true, onPress: () => {} }
            : {
                label:
                  chosen.length > 0
                    ? picked
                      ? `${chosen.length}개로 바꾸기`
                      : `${chosen.length}개 골랐어요`
                    : '하고 싶은 걸 눌러 주세요',
                disabled: chosen.length === 0 || saving,
                onPress: () => void save(),
              }
      }
    />
  );
}

/** 다 골랐는데 겹친 것이 없을 때: 서로 무엇을 골랐는지 보여 주고 다른 것으로 다시 */
function NoMatch({
  people,
  titlesOf,
  onAgain,
  onRest,
}: {
  people: FacePerson[];
  titlesOf: (userId: string) => string[];
  onAgain: () => Promise<void>;
  onRest: () => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <EmptyState
      title="이번엔 안 겹쳤어요"
      description={[
        ...people.map((p) => `${p.name}: ${titlesOf(p.id).join(', ')}`),
        '',
        '다른 것 중에서 다시 골라 볼까요?',
      ].join('\n')}
      actionLabel="다시 고르기"
      onAction={() => {
        if (busy) return;
        setBusy(true);
        void onAgain().finally(() => setBusy(false));
      }}
      secondaryLabel="이번 주말은 쉴래요"
      onSecondary={onRest}
    />
  );
}

/** 후보 중 하나를 이번 주말로 정한 뒤 */
function Planned({ item, weekend }: { item: BucketItem; weekend: Weekend }) {
  const date = item.done?.date ?? item.goal?.date ?? weekend.saturday;
  // 며칠짜리 일정이면 주말이 시작되기 전 날일 수 있다
  const day = date < weekend.saturday ? weekend.saturday : date;
  return (
    <EmptyState
      title={`${dayName(day)}로 정했어요`}
      description={`'${item.title}' 재밌게 다녀와요~`}
      actionLabel="자세히 보기"
      onAction={() =>
        router.replace({ pathname: '/item/[id]', params: { id: item.id } })
      }
      secondaryLabel="목록으로"
      onSecondary={leave}
    />
  );
}

/** 혼자 쓰는 목록: 서버 없이 이 화면에서만. 하나 고르면 바로 날을 정한다 */
function SoloWeekend({
  spaceId,
  weekend,
}: {
  spaceId: string | null;
  weekend: Weekend;
}) {
  const { saturday } = weekend;
  const items = useBucketStore((s) => s.items);
  const [ids, setIds] = useState(() =>
    pickCandidates(items, { saturday }).map((it) => it.id)
  );
  const [own, setOwn] = useState<string[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [deciding, setDeciding] = useState(false);
  const candidates = useMemo(
    () => ids.flatMap((id) => items.find((it) => it.id === id) ?? []),
    [ids, items]
  );
  const weather = useWeekendWeather(candidates, weekend);
  const item = candidates.find((it) => it.id === chosen);

  if (candidates.length === 0) return <NothingToPick />;
  if (deciding && item) {
    return (
      <WeekendResult
        weekend={weekend}
        choices={[{ item, people: [], title: '좋아요, 이걸로 해요!' }]}
        weather={weather}
        celebrate={false}
        onDecide={decide}
        onRest={() => {
          useSettingsStore
            .getState()
            .hideHomeCard(soloRestKey(spaceId, saturday));
          trackStep('weekend_rest');
          showToast('이번 주말은 푹 쉬어요~');
          leave();
        }}
      />
    );
  }
  return (
    <WeekendPick
      weekend={weekend}
      candidates={candidates}
      reasonOf={(it) =>
        weekendReason(it, {
          today: todayKey(),
          wantCount: 0,
          memberCount: 1,
          addedBy: own.includes(it.id) ? '내가' : null,
          weather: weather[it.id],
        })
      }
      selected={new Set(chosen ? [chosen] : [])}
      onToggle={(it) => setChosen(chosen === it.id ? null : it.id)}
      items={items}
      seen={ids}
      onMore={async () =>
        setIds([
          ...ids,
          ...pickCandidates(items, { saturday, exclude: ids }).map(
            (it) => it.id
          ),
        ])
      }
      onAddOwn={async (it) => {
        setIds([...ids, it.id]);
        setOwn([...own, it.id]);
        setChosen(it.id);
      }}
      shared={false}
      button={{
        label: item ? '이걸로 할래요' : '하고 싶은 걸 눌러 주세요',
        disabled: !item,
        onPress: () => setDeciding(true),
      }}
    />
  );
}
