import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Download, X } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

import { ErrorState, Icon, NavBar, Text } from '@/components/atoms';
import { SHARE_COLOR } from '@/components/anniversary/ShareCards';
import { askReport } from '@/components/space/spaceFlow';
import { EmptyState } from '@/components/bucket/EmptyState';
import {
  ENVELOPE,
  EnvelopeFlap,
  EnvelopeFront,
} from '@/components/letter/Envelope';
import { KeepSheet } from '@/components/letter/KeepSheet';
import {
  LetterContent,
  useLetterScale,
} from '@/components/letter/LetterContent';
import { PaperBackground } from '@/components/letter/PaperBackground';
import {
  useKeepLetter,
  type KeepKind,
} from '@/components/letter/useKeepLetter';
import {
  isOpen,
  koreanDay,
  paperOf,
  type Letter,
} from '@/lib/anniversary/letter';
import { showAlert } from '@/lib/dialog';
import { trackStep } from '@/lib/steps';
import {
  deleteLetter,
  fetchLetter,
  fetchLetters,
} from '@/lib/supabase/letters';
import { useAnniversaryStore } from '@/store/useAnniversaryStore';
import { useLetterStore, useLetterStoreReady } from '@/store/useLetterStore';
import { openPhotoViewer } from '@/store/usePhotoViewerStore';
import { useSpace, useSpaceStore } from '@/store/useSpaceStore';

/** 뚜껑이 열리고 → 편지지가 올라오고 → 화면을 채운다 (ms) */
const FLAP_MS = 420;
const RISE_MS = 800;
const FILL_MS = 700;
/** 봉투 안에서 편지지는 화면보다 작다 */
const PAPER_SCALE = 0.7;

const close = () => {
  if (router.canGoBack()) router.back();
  else router.replace('/');
};

/** 편지 읽기. 처음 여는 받은 편지는 봉투부터, 다시 볼 때와 내가 쓴 것은 바로 편지지로 */
export default function LetterScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [letter, setLetter] = useState<Letter | 'none' | null>(null);
  const [error, setError] = useState<unknown>(null);
  const hydrated = useLetterStoreReady();
  // 알림으로 앱을 켰으면 로그인이 끝난 뒤에 받는다 (그 전에는 없는 편지로 보인다)
  const ready = useSpaceStore((s) => s.status !== 'loading');

  const load = useCallback(async () => {
    try {
      setLetter((await fetchLetter(id)) ?? 'none');
      setError(null);
    } catch (e) {
      setError(e);
    }
  }, [id]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 받은 뒤에 바꾼다
    if (ready) void load();
  }, [ready, load]);

  if (letter && letter !== 'none' && hydrated) {
    return <LetterReader key={letter.id} letter={letter} />;
  }
  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-background">
      <NavBar title="편지" onBack={close} />
      {letter === 'none' ? (
        <EmptyState
          title="편지를 찾지 못했어요"
          description="지워졌거나 아직 열리지 않은 편지예요."
        />
      ) : error ? (
        <ErrorState
          error={error}
          title="편지를 불러오지 못했어요"
          onRetry={() => void load()}
        />
      ) : (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator />
        </View>
      )}
    </SafeAreaView>
  );
}

export function LetterReader({ letter }: { letter: Letter }) {
  const me = useSpaceStore((s) => s.userId);
  const mine = letter.author === me;
  const paper = paperOf(letter.paper);
  const kind = useAnniversaryStore(
    (s) =>
      s.bySpace[letter.spaceId]?.find((a) => a.id === letter.anniversaryId)
        ?.kind ?? 'couple'
  );
  const color = SHARE_COLOR[kind];
  const { busy, keep, sheet } = useKeepLetter(letter);
  const reduced = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [wrapped] = useState(
    () => !mine && !useLetterStore.getState().opened.includes(letter.id)
  );
  const [stage, setStage] = useState<'closed' | 'opening' | 'reading'>(
    wrapped ? 'closed' : 'reading'
  );
  const flap = useSharedValue(wrapped ? 0 : 1);
  const rise = useSharedValue(wrapped ? 0 : 1);
  const fill = useSharedValue(wrapped ? 0 : 1);

  const open = () => {
    if (stage !== 'closed') return;
    useLetterStore.getState().markOpened(letter.id);
    trackStep('anniversary_letter', 'opened');
    if (reduced) {
      flap.set(1);
      rise.set(1);
      fill.set(1);
      setStage('reading');
      return;
    }
    setStage('opening');
    flap.set(
      withTiming(1, { duration: FLAP_MS, easing: Easing.inOut(Easing.ease) })
    );
    rise.set(
      withDelay(
        FLAP_MS,
        withTiming(1, {
          duration: RISE_MS,
          easing: Easing.bezier(0.2, 0.8, 0.2, 1),
        })
      )
    );
    fill.set(
      withDelay(
        FLAP_MS + RISE_MS,
        withTiming(1, {
          duration: FILL_MS,
          easing: Easing.bezier(0.2, 0.8, 0.2, 1),
        })
      )
    );
  };
  useEffect(() => {
    if (stage !== 'opening') return;
    const timer = setTimeout(
      () => setStage('reading'),
      FLAP_MS + RISE_MS + FILL_MS
    );
    return () => clearTimeout(timer);
  }, [stage]);

  // 봉투는 화면 가운데보다 조금 아래에 (편지지가 위로 올라올 자리)
  const envWidth = Math.min(width - 80, 320);
  const envHeight = (envWidth * ENVELOPE.height) / ENVELOPE.width;
  const envLeft = (width - envWidth) / 2;
  const envTop = height / 2 - envHeight / 2 + 40;
  const paperWidth = width * PAPER_SCALE;
  // 좁은 화면에서도 편지지가 봉투보다 넓어지지 않게
  const scale = Math.min(
    PAPER_SCALE,
    ((envWidth - 24) / paperWidth) * PAPER_SCALE
  );

  const paperStyle = useAnimatedStyle(() => {
    const f = fill.get();
    const r = rise.get();
    // 닫혀 있을 때는 봉투 앞면 뒤에 다 숨는다
    const shut = envHeight * 0.45;
    const up = envHeight * 1.2;
    const seen = shut + (up - shut) * r;
    const top = envTop + envHeight * 0.52 - seen + (1 - r) * envHeight * 0.02;
    const s = interpolate(f, [0, 1], [scale, 1]);
    return {
      height: interpolate(
        f,
        [0, 1],
        [(seen + envHeight * 0.42) / scale, height]
      ),
      borderRadius: interpolate(f, [0, 1], [18, 0]),
      transform: [
        { translateX: ((width * (1 - scale)) / 2) * (1 - f) },
        { translateY: top * (1 - f) },
        { scale: s },
      ],
    };
  });
  // 편지지가 화면을 채우는 동안 봉투는 아래로 물러난다
  const awayStyle = useAnimatedStyle(() => ({
    opacity: interpolate(fill.get(), [0.25, 0.7], [1, 0], 'clamp'),
    transform: [{ translateY: fill.get() * height * 0.6 }],
  }));
  const titleStyle = useAnimatedStyle(() => ({
    opacity: 1 - Math.min(1, fill.get() * 2),
  }));
  const hintStyle = useAnimatedStyle(() => ({
    opacity: 1 - Math.min(1, flap.get() * 3),
  }));

  const env = {
    position: 'absolute' as const,
    left: envLeft,
    top: envTop,
    width: envWidth,
    height: envHeight,
  };

  return (
    <View className="flex-1" style={{ backgroundColor: color.strong }}>
      {/* 저장할 그림은 편지지 뒤에 그린다 */}
      {sheet}
      <StatusBar
        style={stage !== 'reading' || paper.key === 'night' ? 'light' : 'dark'}
      />
      {stage !== 'reading' ? (
        <>
          <Animated.View
            style={[
              {
                position: 'absolute',
                left: 24,
                right: 24,
                top: insets.top + 32,
              },
              titleStyle,
            ]}
          >
            <Text
              allowFontScaling={false}
              size={15}
              style={{ color: '#FFFFFF' }}
            >
              {letter.fromName
                ? `${letter.fromName} 님의 편지`
                : '편지가 왔어요'}
            </Text>
            <Text
              allowFontScaling={false}
              weight="600"
              size={38}
              numberOfLines={2}
              style={{ color: '#FFFFFF' }}
            >
              {letter.label}
            </Text>
          </Animated.View>
          <Animated.View pointerEvents="none" style={[env, awayStyle]}>
            <View
              className="flex-1"
              style={{
                backgroundColor: paper.envelope.inside,
                borderRadius: 14,
              }}
            />
            <Flap paper={paper} width={envWidth} flap={flap} back />
          </Animated.View>
        </>
      ) : null}

      <Animated.View
        pointerEvents={stage === 'reading' ? 'auto' : 'none'}
        accessibilityElementsHidden={stage !== 'reading'}
        importantForAccessibility={
          stage === 'reading' ? 'auto' : 'no-hide-descendants'
        }
        style={[
          {
            position: 'absolute',
            left: 0,
            top: 0,
            width,
            overflow: 'hidden',
            transformOrigin: 'top left',
          },
          paperStyle,
        ]}
      >
        <PaperPage
          letter={letter}
          mine={mine}
          ink={color.ink}
          reading={stage === 'reading'}
          busy={busy}
          onKeep={(kind) => void keep(kind)}
        />
      </Animated.View>

      {stage !== 'reading' ? (
        <>
          <Animated.View style={[env, awayStyle]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="봉투 열기"
              onPress={open}
              className="flex-1"
            >
              <EnvelopeFront paper={paper} width={envWidth} />
              <Flap paper={paper} width={envWidth} flap={flap} />
            </Pressable>
          </Animated.View>
          <Animated.View
            pointerEvents="none"
            style={[
              {
                position: 'absolute',
                left: 0,
                right: 0,
                top: envTop + envHeight + 32,
              },
              hintStyle,
            ]}
          >
            <Text
              weight="600"
              size={16}
              className="text-center"
              style={{ color: '#FFFFFF' }}
            >
              봉투를 눌러 열어 보세요
            </Text>
          </Animated.View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="나중에 열기"
            onPress={close}
            className="absolute right-3 h-11 w-11 items-center justify-center active:opacity-60"
            style={{ top: insets.top + 6 }}
          >
            <Icon as={X} size={24} color="#FFFFFF" />
          </Pressable>
        </>
      ) : null}
    </View>
  );
}

/**
 * 봉투 뚜껑. 위쪽 변을 축으로 넘어간다: 앞에서 닫힌 쪽이 접히고, 편지지 뒤에서 열린 쪽이 펴진다
 * (한 장을 뒤집으면 편지지 앞뒤를 오가야 해서 두 장으로 나눴다)
 */
function Flap({
  paper,
  width,
  flap,
  back = false,
}: {
  paper: ReturnType<typeof paperOf>;
  width: number;
  flap: SharedValue<number>;
  back?: boolean;
}) {
  const style = useAnimatedStyle(() => {
    const at = 1 - flap.get() * 2;
    const shown = back ? at < 0 : at >= 0;
    return { opacity: shown ? 1 : 0, transform: [{ scaleY: at || 0.001 }] };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          left: 0,
          top: 0,
          width,
          transformOrigin: 'top',
        },
        style,
      ]}
    >
      <EnvelopeFlap paper={paper} width={width} seal={!back} />
    </Animated.View>
  );
}

/** 편지지 한 장: 바탕은 그대로 있고 글만 위아래로 움직인다 */
function PaperPage({
  letter,
  mine,
  ink,
  reading,
  busy,
  onKeep,
}: {
  letter: Letter;
  mine: boolean;
  ink: string;
  /** 봉투에서 나오는 동안에는 버튼을 숨긴다 */
  reading: boolean;
  busy: KeepKind | null;
  onKeep: (kind: KeepKind) => void;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const scale = useLetterScale();
  const paper = paperOf(letter.paper);
  const night = paper.key === 'night';
  const [now] = useState(() => Date.now());
  const opened = isOpen(letter, now);
  const [keeping, setKeeping] = useState(false);
  const canReply = useCanReply(letter, mine, now);

  const remove = () =>
    showAlert(
      '보낸 편지를 지울까요?',
      '받은 사람에게서도 사라지고 되돌릴 수 없어요.',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '지우기',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteLetter(letter);
              close();
            } catch {
              showAlert('지우지 못했어요', '연결을 확인하고 다시 해 주세요.');
            }
          },
        },
      ]
    );

  const strong = night
    ? { bg: '#FFFFFF', fg: paper.bg }
    : { bg: ink, fg: '#FFFFFF' };
  const soft = night
    ? { bg: 'rgba(255,255,255,0.16)', fg: '#FFFFFF' }
    : { bg: `${ink}1F`, fg: ink };
  const barHeight = insets.top + 56;

  return (
    <View style={{ width, height }}>
      <PaperBackground paper={paper} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: barHeight + 8,
          paddingHorizontal: 26,
          paddingBottom: insets.bottom + 32,
        }}
      >
        <LetterContent
          letter={letter}
          photo={letter.photoPath ? { path: letter.photoPath } : null}
          width={width - 52}
          unit={scale}
          onPhotoPress={() =>
            openPhotoViewer(
              [
                {
                  uri: null,
                  path: letter.photoPath!,
                  caption: `${letter.label} 편지`,
                },
              ],
              0
            )
          }
        />
        {opened ? (
          <View className="gap-3 pt-9">
            {canReply ? (
              <Action
                label="나도 답장 쓰기"
                {...strong}
                onPress={() => {
                  trackStep('anniversary_letter', 'reply');
                  router.push({
                    pathname: '/anniversary/letter-write',
                    params: {
                      id: letter.anniversaryId,
                      space: letter.spaceId,
                    },
                  });
                }}
              />
            ) : null}
            <Action
              label={busy ? '만드는 중…' : '간직하기'}
              icon
              {...soft}
              disabled={!!busy}
              onPress={() => setKeeping(true)}
            />
            {mine ? (
              <Pressable
                accessibilityRole="button"
                onPress={remove}
                className="h-11 items-center justify-center self-center px-4 active:opacity-60"
              >
                <Text weight="600" size={14} style={{ color: paper.ink }}>
                  보낸 편지 지우기
                </Text>
              </Pressable>
            ) : (
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  askReport({
                    spaceId: letter.spaceId,
                    targetUserId: letter.author,
                    name: letter.fromName ?? '보낸 사람',
                    letter: { id: letter.id, body: letter.body },
                    onBlocked: close,
                  })
                }
                className="h-11 items-center justify-center self-center px-4 active:opacity-60"
              >
                <Text size={13} style={{ color: paper.ink, opacity: 0.7 }}>
                  편지 신고하기
                </Text>
              </Pressable>
            )}
          </View>
        ) : null}
      </ScrollView>
      {/* 위로 올라간 글이 버튼과 겹쳐 보이지 않게 바탕을 깐다 */}
      <View
        className="absolute left-0 right-0 top-0 flex-row items-end justify-between overflow-hidden px-3 pb-1.5"
        style={{ height: barHeight }}
      >
        <View className="absolute left-0 right-0 top-0" style={{ height }}>
          <PaperBackground paper={paper} />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="닫기"
          onPress={close}
          className="h-11 w-11 items-center justify-center active:opacity-60"
        >
          {reading ? <Icon as={X} size={24} color={paper.ink} /> : null}
        </Pressable>
        {opened && reading ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="간직하기"
            disabled={!!busy}
            onPress={() => setKeeping(true)}
            className="h-11 w-11 items-center justify-center active:opacity-60"
          >
            {busy ? (
              <ActivityIndicator color={paper.ink} />
            ) : (
              <Icon as={Download} size={22} color={paper.ink} />
            )}
          </Pressable>
        ) : null}
      </View>
      <KeepSheet
        visible={keeping}
        paper={paper}
        onClose={() => setKeeping(false)}
        onPick={onKeep}
      />
    </View>
  );
}

/** 답장은 그날 하루, 아직 내 편지를 보내지 않았을 때 (하루에 한 통이다) */
function useCanReply(letter: Letter, mine: boolean, now: number) {
  const me = useSpaceStore((s) => s.userId);
  const alone = (useSpace(letter.spaceId)?.memberCount ?? 0) < 2;
  const today = !mine && !alone && letter.day === koreanDay(now);
  const [free, setFree] = useState(false);
  // 답장을 보내고 돌아오면 다시 본다
  useFocusEffect(
    useCallback(() => {
      if (!today) return;
      let cancelled = false;
      fetchLetters(letter.anniversaryId)
        .then((all) => {
          if (cancelled) return;
          setFree(!all.some((l) => l.author === me && l.day === letter.day));
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }, [today, letter, me])
  );
  return today && free;
}

function Action({
  label,
  bg,
  fg,
  icon,
  disabled,
  onPress,
}: {
  label: string;
  bg: string;
  fg: string;
  icon?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      className="h-14 flex-row items-center justify-center gap-2 rounded-full active:opacity-70"
      style={{ backgroundColor: bg, opacity: disabled ? 0.5 : 1 }}
    >
      {icon ? <Icon as={Download} size={18} color={fg} /> : null}
      <Text weight="600" size={16} style={{ color: fg }}>
        {label}
      </Text>
    </Pressable>
  );
}
