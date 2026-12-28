import { router, useLocalSearchParams } from 'expo-router';
import { Check, Circle, SendHorizontal } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  ErrorState,
  Icon,
  NavBar,
  ProgressBar,
  Text,
  TextField,
} from '@/components/atoms';
import { TextArea } from '@/components/atoms/TextArea';
import { BottomBar } from '@/components/bucket/BottomBar';
import { EmptyState } from '@/components/bucket/EmptyState';
import { ItemIcon } from '@/components/bucket/ItemIcon';
import { SeasonSection } from '@/components/bucket/SeasonSection';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';
import { useTogether } from '@/hooks/useTogether';
import { parseItems, suggestItemsLive, type SuggestProgress } from '@/lib/ai';
import { ensureAiConsent } from '@/lib/aiConsent';
import {
  draftToSuggestion,
  pickAiPlace,
  suggestionToInput,
  type AiSuggestion,
} from '@/lib/bucket/aiDraft';
import { splitLocally } from '@/lib/bucket/localDraft';
import {
  AI_REVEAL_AFTER,
  pickTemplates,
  seasonPicks,
} from '@/lib/bucket/templates';
import { getCategory, KIND_META, newTodoId } from '@/lib/bucket/types';
import { showAlert } from '@/lib/dialog';
import { errorMessage } from '@/lib/errors';
import { hapticSelect, hapticSuccess } from '@/lib/haptics';
import { searchKakaoPlaces } from '@/lib/kakao';
import { cn } from '@/lib/utils';
import { trackStep } from '@/lib/steps';
import { useBucketStore } from '@/store/useBucketStore';

const MAX_TEXT = 500;
/** 추천할 때 AI에게 보여줄 담아 둔 항목 수 (최근 것부터) */
const MAX_KNOWN = 60;
/** 원하는 것을 말하는 글의 길이, 그리고 AI에게 같이 보내는 최근 글 수 (서버와 같다) */
const MAX_ASK = 200;
const MAX_ASKS = 3;
/** 한 번에 추천받는 개수 (서버 지시와 같다). 진행 상황을 '몇 개 중 몇 개'로 보여줄 때 쓴다 */
const SUGGEST_COUNT = 5;

type State =
  | { status: 'idle' }
  | { status: 'loading'; progress?: SuggestProgress }
  | { status: 'error'; message: string }
  | { status: 'ready'; drafts: AiSuggestion[] };

/**
 * 추천받기 / 여러 개 담기. ?mode=suggest 면 담아 둔 것과 어울리는 새 항목을 장소·할 것까지 추천하고
 * (아래 입력칸에 원하는 걸 말하면 그 말에 맞춰 다시 추천한다),
 * 아니면 말하듯 쓴 글을 항목 여러 개로 나눈다. 둘 다 결과에서 담을 것을 골라 한 번에 담는다.
 *
 * 처음에는 앱에 든 템플릿으로 고르고 나눈다 (AI를 부르지 않아 바로 나오고 비용이 없다).
 * 템플릿이 맞지 않는 것 같을 때만 'AI로 맞춤 추천받기'(나누기는 'AI로 다시 나누기')를 보여 준다:
 * 다른 추천을 AI_REVEAL_AFTER번 받았거나, 말한 것을 템플릿이 알아듣지 못했거나, 나눈 결과가 미덥지 않을 때.
 *
 * 추천 맨 위에는 그 무렵에만 계절 모음(크리스마스, 연말·새해)을 따로 둔다. ?season=1 은 홈의 계절 안내로
 * 들어온 것이라, 아래 추천을 미리 골라 두지 않는다 (모음에서 고른 것만 담기게).
 */
export default function AiAddScreen() {
  const { mode, season } = useLocalSearchParams<{
    mode?: string;
    season?: string;
  }>();
  const fromSeason = season === '1';
  const suggest = mode === 'suggest';
  const together = useTogether();
  const keyboardHeight = useKeyboardHeight();
  const addItems = useBucketStore((s) => s.addItems);

  /** 지금 열려 있는 계절 모음 (담아 둔 것은 빼고). 화면을 여는 동안은 바뀌지 않는다 */
  const [seasons] = useState(() =>
    suggest
      ? seasonPicks(useBucketStore.getState().items.map((it) => it.title))
      : []
  );
  const seasonItems = seasons.flatMap((s) => s.items);
  const [seasonSelected, setSeasonSelected] = useState<Set<string>>(
    () => new Set()
  );

  /** 템플릿 추천 (담아 둔 것, 위 계절 모음에 있는 것과 이번 화면에서 이미 보여준 것은 빼고) */
  const templatePicks = (requests: string[], shownTitles: string[]) => {
    const items = useBucketStore.getState().items;
    return pickTemplates({
      // 원하는 걸 말하면 모음이 접히니, 그때는 모음에 있는 것도 추천한다 (이미 고른 것만 뺀다)
      existing: [
        ...items,
        ...seasonItems.filter(
          (it) => requests.length === 0 || seasonSelected.has(it.title)
        ),
      ].map((it) => it.title),
      shown: shownTitles,
      requests,
      together,
      savedCategories: items.map((it) => it.category),
    });
  };
  // 추천은 화면을 열자마자 템플릿으로 바로 보여 준다
  const [first] = useState(() =>
    suggest ? templatePicks([], []).items : null
  );

  const [text, setText] = useState('');
  const [state, setState] = useState<State>(
    first ? { status: 'ready', drafts: first } : { status: 'idle' }
  );
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(fromSeason ? [] : first?.map((d) => d.title))
  );
  /** 이번 화면에서 이미 보여준 추천 (다시 추천받을 때 겹치지 않게) */
  const [shown, setShown] = useState<string[]>(
    () => first?.map((d) => d.title) ?? []
  );
  /** 템플릿으로 고르는 중인지, AI에게 받는 중인지 */
  const [source, setSource] = useState<'template' | 'ai'>('template');
  /** 템플릿 추천을 다시 받은 횟수 */
  const [refreshes, setRefreshes] = useState(0);
  /** 'AI로 맞춤 추천받기'를 보여 줄지 (템플릿이 맞지 않는 것 같을 때) */
  const [aiOffered, setAiOffered] = useState(false);
  /** 추천받으면서 원하는 걸 말한 글들 (말한 순서대로, 최근 것만) */
  const [asks, setAsks] = useState<string[]>([]);
  const [ask, setAsk] = useState('');
  const [adding, setAdding] = useState(false);

  /** 동의하지 않았으면 null */
  const fetchDrafts = async (requests: string[]) => {
    if (!(await ensureAiConsent())) return null;
    const known = useBucketStore
      .getState()
      .items.map((it) => it.title)
      .slice(0, MAX_KNOWN);
    if (suggest) {
      return suggestItemsLive(
        [...shown, ...seasonSelected, ...known],
        together,
        requests,
        // 답이 쓰이는 동안: 어느 단계인지와 지금까지 완성된 추천
        (progress) =>
          setState((prev) =>
            prev.status === 'loading' ? { status: 'loading', progress } : prev
          )
      );
    }
    return (await parseItems(text.trim(), known)).map(draftToSuggestion);
  };
  const showDrafts = (drafts: AiSuggestion[] | null) => {
    if (!drafts) {
      // 동의하지 않았으면: 추천은 화면을 닫고, 글로 담기는 쓰던 글로 돌아간다
      if (suggest) router.back();
      else setState({ status: 'idle' });
      return;
    }
    setState({ status: 'ready', drafts });
    setSelected(new Set(fromSeason ? [] : drafts.map((d) => d.title)));
    setShown((prev) => [...prev, ...drafts.map((d) => d.title)]);
  };
  const showError = (e: unknown) =>
    setState({ status: 'error', message: errorMessage(e) });

  const load = (requests: string[] = asks, via: 'template' | 'ai' = source) => {
    if (via === 'template') {
      if (suggest) {
        const { items, understood } = templatePicks(requests, shown);
        if (!understood) setAiOffered(true);
        showDrafts(items);
      } else {
        const known = useBucketStore.getState().items.map((it) => it.title);
        const { drafts: split, weak } = splitLocally(text.trim(), known);
        if (weak) setAiOffered(true);
        showDrafts(split.map(draftToSuggestion));
      }
      return;
    }
    setState({ status: 'loading' });
    fetchDrafts(requests).then(showDrafts).catch(showError);
  };

  /** '다른 추천': 템플릿을 여러 번 다시 받으면 AI도 써 볼 수 있게 한다 */
  const refresh = () => {
    if (source === 'template') {
      const next = refreshes + 1;
      setRefreshes(next);
      if (next >= AI_REVEAL_AFTER) setAiOffered(true);
    }
    load();
  };

  /** 숨겨 둔 AI로 바꿔서 받기 (추천은 말한 것까지, 나누기는 쓴 글을 다시) */
  const switchToAi = () => {
    setSource('ai');
    load(asks, 'ai');
  };

  /** 템플릿 결과 아래에 두는, AI로 받아 보기 */
  const aiOffer =
    aiOffered && source === 'template' && !adding ? (
      <AiOffer suggest={suggest} onPress={switchToAi} />
    ) : null;

  /** 원하는 걸 말해서 다시 추천받기 */
  const sendAsk = () => {
    const said = ask.trim();
    if (!said || state.status === 'loading') return;
    const next = [...asks, said].slice(-MAX_ASKS);
    setAsks(next);
    setAsk('');
    load(next);
  };

  const toggled = (prev: Set<string>, title: string) => {
    const next = new Set(prev);
    if (next.has(title)) next.delete(title);
    else next.add(title);
    return next;
  };
  const toggle = (title: string) => {
    hapticSelect();
    setSelected((prev) => toggled(prev, title));
  };
  const toggleSeason = (title: string) => {
    hapticSelect();
    setSeasonSelected((prev) => toggled(prev, title));
  };

  const drafts = state.status === 'ready' ? state.drafts : [];
  /** 담을 것: 계절 모음에서 고른 것 + 추천에서 고른 것 (이름이 같으면 하나만) */
  const picked = [
    ...seasonItems.filter((d) => seasonSelected.has(d.title)),
    ...drafts.filter(
      (d) => selected.has(d.title) && !seasonSelected.has(d.title)
    ),
  ];

  // 빠르게 두 번 눌러도 한 번만 담는다
  const added = useRef(false);
  const addSelected = async () => {
    if (added.current) return;
    added.current = true;
    setAdding(true);
    // AI가 적은 장소 이름을 카카오에서 찾아, 이름이 맞는 곳만 핀으로 붙인다. 못 찾으면 지역 글자만 남는다
    const places = await Promise.all(
      picked.map((d) =>
        d.placeQuery
          ? searchKakaoPlaces(d.placeQuery)
              .then((found) => pickAiPlace(found, d.placeQuery))
              .catch(() => null)
          : null
      )
    );
    addItems(picked.map((d, i) => suggestionToInput(d, places[i], newTodoId)));
    const fromSeasons = seasonItems.filter((d) =>
      seasonSelected.has(d.title)
    ).length;
    if (fromSeasons > 0) trackStep('season_added', `${fromSeasons}`);
    hapticSuccess();
    router.back();
    showAlert(`${picked.length}개를 담았어요`);
  };

  /** 추천 아래에 두는, 원하는 걸 말하는 칸 */
  const askBar = suggest ? (
    <View className="flex-row items-center gap-2 px-5 pb-1 pt-2">
      <TextField
        value={ask}
        onChangeText={setAsk}
        placeholder="원하는 걸 말해 보세요 (예: 비 오는 날 실내에서)"
        maxLength={MAX_ASK}
        returnKeyType="send"
        onSubmitEditing={sendAsk}
        editable={!adding}
        className="flex-1"
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="이 말에 맞춰 추천받기"
        disabled={ask.trim().length === 0 || adding}
        onPress={sendAsk}
        className={cn(
          'h-12 w-12 items-center justify-center rounded-full bg-primary active:opacity-70',
          ask.trim().length === 0 && 'opacity-40'
        )}
      >
        <Icon
          as={SendHorizontal}
          size={20}
          className="text-primary-foreground"
        />
      </Pressable>
    </View>
  ) : null;

  /** 지금까지 말한 것 (말풍선) */
  const askBubbles =
    asks.length > 0 ? (
      <View className="items-end gap-1.5 pb-1">
        {asks.map((said, i) => (
          <View
            key={`${i}-${said}`}
            className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-3.5 py-2"
          >
            <Text size={14} className="text-primary-foreground">
              {said}
            </Text>
          </View>
        ))}
      </View>
    ) : null;

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-background">
      <NavBar
        title={
          suggest
            ? source === 'ai'
              ? 'AI 맞춤 추천'
              : '추천 받기'
            : '말하듯 써서 여러 개 담기'
        }
        right={
          state.status === 'ready' && !adding ? (
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={() =>
                suggest ? refresh() : setState({ status: 'idle' })
              }
            >
              <Text weight="600" size={14} className="text-primary">
                {suggest ? '다른 추천' : '다시 쓰기'}
              </Text>
            </Pressable>
          ) : null
        }
      />
      <View className="flex-1" style={{ paddingBottom: keyboardHeight }}>
        {state.status === 'idle' ? (
          <>
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerClassName="gap-3 px-5 pb-8 pt-2"
              keyboardShouldPersistTaps="handled"
            >
              <Text variant="muted" size={13}>
                하고 싶은 걸 쉼표나 줄바꿈, &apos;그리고&apos;로 이어서 써
                주세요. 하나씩 나눠 드려요.
              </Text>
              <TextArea
                value={text}
                onChangeText={setText}
                placeholder="예) 부산 바다 보러 가기, 요트 타기, 경주 불국사 가기"
                maxLength={MAX_TEXT}
                autoFocus
                className="min-h-[140px]"
              />
            </ScrollView>
            <BottomBar>
              <Button
                label="나누기"
                disabled={text.trim().length === 0}
                onPress={() => load()}
              />
            </BottomBar>
          </>
        ) : state.status === 'loading' ? (
          suggest ? (
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerClassName="gap-2 px-5 pb-8 pt-1"
            >
              {askBubbles}
              <SuggestSteps progress={state.progress} asked={asks.length > 0} />
              {(state.progress?.done ?? []).map((draft) => (
                <SuggestionCard key={draft.title} draft={draft} />
              ))}
            </ScrollView>
          ) : (
            <View className="items-center gap-3 py-10">
              <ActivityIndicator />
              <Text variant="muted">하나씩 나누고 있어요</Text>
            </View>
          )
        ) : state.status === 'error' ? (
          <>
            <View className="flex-1">
              <ErrorState
                title={suggest ? '추천을 받지 못했어요' : '나누지 못했어요'}
                description={state.message}
                onRetry={() => load()}
              />
            </View>
            {askBar}
            {suggest ? <BottomBar>{null}</BottomBar> : null}
          </>
        ) : drafts.length === 0 ? (
          <>
            <View className="flex-1">
              <View className="px-5 pt-1">{askBubbles}</View>
              <EmptyState
                title={
                  suggest ? '추천할 걸 찾지 못했어요' : '담을 걸 찾지 못했어요'
                }
                description={
                  suggest
                    ? '다르게 말해 보거나 잠시 후 다시 받아 보세요.'
                    : '이미 담아 둔 것만 있거나, 하고 싶은 걸 찾지 못했어요.'
                }
              />
              <View className="px-5">{aiOffer}</View>
            </View>
            {askBar}
            {suggest ? <BottomBar>{null}</BottomBar> : null}
          </>
        ) : (
          <>
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerClassName="gap-2 px-5 pb-4 pt-1"
              keyboardShouldPersistTaps="handled"
            >
              {/* 원하는 걸 말하면 그 답이 먼저 보이게 계절 모음은 접는다 (고른 것은 그대로 담긴다) */}
              {seasons.length > 0 && asks.length === 0 ? (
                <>
                  <SeasonSection
                    seasons={seasons}
                    selected={seasonSelected}
                    disabled={adding}
                    onToggle={toggleSeason}
                  />
                  <Text weight="700" size={17} className="pb-1">
                    이런 건 어때요?
                  </Text>
                </>
              ) : null}
              {askBubbles}
              {/* 접힌 모음에서 골라 둔 것: 무엇이 같이 담기는지 보이고, 뺄 수도 있게 */}
              {asks.length > 0
                ? seasonItems
                    .filter((item) => seasonSelected.has(item.title))
                    .map((item) => (
                      <SuggestionCard
                        key={item.title}
                        draft={item}
                        selected
                        disabled={adding}
                        onPress={() => toggleSeason(item.title)}
                      />
                    ))
                : null}
              {drafts.map((draft) => (
                <SuggestionCard
                  key={draft.title}
                  draft={draft}
                  selected={selected.has(draft.title)}
                  disabled={adding}
                  onPress={() => toggle(draft.title)}
                />
              ))}
              {aiOffer}
            </ScrollView>
            {askBar}
            <BottomBar>
              <Button
                label={
                  adding
                    ? '담는 중…'
                    : picked.length > 0
                      ? `${picked.length}개 담기`
                      : '담을 걸 골라주세요'
                }
                disabled={picked.length === 0 || adding}
                onPress={() => void addSelected()}
              />
            </BottomBar>
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

/**
 * 추천받는 동안의 단계와 진행 막대. 단계는 서버가 알려 주는 실제 진행이고
 * (연결됨 → 고르는 중 → 쓰는 중), 막대는 다섯 개 중 몇 개가 완성됐는지를 따른다.
 */
function SuggestSteps({
  progress,
  asked,
}: {
  progress: SuggestProgress | undefined;
  /** 원하는 걸 말해서 받는 중인지 */
  asked: boolean;
}) {
  const count = Math.min(progress?.done.length ?? 0, SUGGEST_COUNT);
  const writing = progress?.stage === 'writing';
  const steps = [
    { label: '담아 둔 것 살펴보기', state: progress ? 'done' : 'active' },
    {
      label: asked ? '말한 것에 맞는 것 고르기' : '어울리는 것 고르기',
      state: writing ? 'done' : progress ? 'active' : 'waiting',
    },
    {
      label: `장소와 할 것 채우기 (${count}/${SUGGEST_COUNT})`,
      state: writing ? 'active' : 'waiting',
    },
  ] as const;
  // 고르는 동안은 얼마나 남았는지 알 수 없어서 앞부분만 채워 두고, 쓰기 시작하면 완성된 개수만큼 늘린다
  const percent = !progress
    ? 4
    : !writing
      ? 12
      : 20 + (count / SUGGEST_COUNT) * 80;

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={`추천을 만드는 중, ${SUGGEST_COUNT}개 중 ${count}개 완성`}
      className="gap-3 rounded-2xl p-4 bg-accent"
    >
      <ProgressBar value={percent} />
      <View className="gap-2">
        {steps.map((step) => (
          <View key={step.label} className="flex-row items-center gap-2">
            <View className="h-5 w-5 items-center justify-center">
              {step.state === 'done' ? (
                <Icon as={Check} size={16} className="text-primary" />
              ) : step.state === 'active' ? (
                <ActivityIndicator size="small" />
              ) : (
                <Icon as={Circle} size={10} className="text-muted-foreground" />
              )}
            </View>
            <Text
              size={14}
              weight={step.state === 'active' ? '600' : '400'}
              className={
                step.state === 'waiting' ? 'text-muted-foreground' : undefined
              }
            >
              {step.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** 템플릿이 마음에 들지 않을 때만 보이는, AI로 받아 보기 */
function AiOffer({
  suggest,
  onPress,
}: {
  suggest: boolean;
  onPress: () => void;
}) {
  return (
    <View className="mt-2 gap-2 rounded-2xl border border-dashed border-border p-4">
      <Text weight="600" size={14}>
        {suggest ? '마음에 드는 게 없나요?' : '잘못 나뉘었나요?'}
      </Text>
      <Text variant="muted" size={13}>
        {suggest
          ? 'AI가 담아 둔 것과 말한 것을 보고 맞춤으로 골라 드려요.'
          : 'AI가 쓴 글을 읽고 다시 나눠 드려요.'}
      </Text>
      <Button
        variant="outline"
        size="md"
        label={suggest ? 'AI로 맞춤 추천받기' : 'AI로 다시 나누기'}
        onPress={onPress}
      />
    </View>
  );
}

/** 추천 하나: 이름, 분류와 지역, 할 것. onPress가 없으면(받는 중) 고를 수 없는 카드로만 보여준다 */
function SuggestionCard({
  draft,
  selected = false,
  disabled = false,
  onPress,
}: {
  draft: AiSuggestion;
  selected?: boolean;
  disabled?: boolean;
  onPress?: () => void;
}) {
  const where = draft.placeQuery || draft.location;
  return (
    <Pressable
      accessibilityRole={onPress ? 'checkbox' : 'text'}
      accessibilityState={onPress ? { checked: selected } : undefined}
      disabled={disabled || !onPress}
      onPress={onPress}
      className={cn(
        'flex-row items-start gap-3 rounded-2xl border bg-card p-4',
        selected ? 'border-2 border-primary' : 'border-border'
      )}
    >
      <ItemIcon item={draft} size={44} iconSize={20} />
      <View className="flex-1 gap-0.5">
        <Text weight="600" size={15} numberOfLines={2}>
          {draft.title}
        </Text>
        <Text variant="muted" size={12} numberOfLines={1}>
          {KIND_META[draft.kind].label} · {getCategory(draft.category).label}
          {where ? ` · ${where}` : ''}
        </Text>
        {draft.todos.length > 0 ? (
          <View className="gap-0.5 pt-1.5">
            {draft.todos.map((todo) => (
              <Text key={todo} variant="muted" size={13} numberOfLines={1}>
                {`· ${todo}`}
              </Text>
            ))}
          </View>
        ) : null}
      </View>
      {onPress ? (
        <View
          className={cn(
            'h-7 w-7 items-center justify-center rounded-full border-2',
            selected
              ? 'border-primary bg-primary'
              : 'border-muted bg-background'
          )}
        >
          {selected ? (
            <Icon as={Check} size={16} className="text-primary-foreground" />
          ) : null}
        </View>
      ) : null}
    </Pressable>
  );
}
