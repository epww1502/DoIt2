import { useLocalSearchParams } from 'expo-router';
import { ImagePlus, Palette, X, type LucideIcon } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, ErrorState, Icon, NavBar, Text } from '@/components/atoms';
import { BottomBar } from '@/components/bucket/BottomBar';
import { EmptyState } from '@/components/bucket/EmptyState';
import { ClosedEnvelope } from '@/components/letter/Envelope';
import {
  letterText,
  lineOf,
  Rules,
  useLetterScale,
} from '@/components/letter/LetterContent';
import { PaperBackground } from '@/components/letter/PaperBackground';
import { PaperPicker } from '@/components/letter/PaperPicker';
import { Polaroid, type LetterPhoto } from '@/components/letter/Polaroid';
import { PersonAvatar } from '@/components/space/PersonAvatar';
import { fontStyle } from '@/constants/fonts';
import { useKeyboardAwareForm } from '@/hooks/useKeyboardHeight';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import {
  cleanBody,
  dayName,
  isOpen,
  letterTarget,
  MAX_LETTER,
  opensText,
  paperOf,
  recipientName,
  senderName,
  type Letter,
} from '@/lib/anniversary/letter';
import type { Anniversary } from '@/lib/anniversary/types';
import { deletePhoto, pickPhoto, showPhotoLoadError } from '@/lib/bucket/photo';
import { showAlert } from '@/lib/dialog';
import { trackStep } from '@/lib/steps';
import {
  fetchLetters,
  LetterOpenedError,
  saveLetter,
} from '@/lib/supabase/letters';
import { showToast } from '@/lib/toast';
import { cn } from '@/lib/utils';
import { randomUUID } from '@/lib/uuid';
import { useAnniversaryStore } from '@/store/useAnniversaryStore';
import { useLetterStore, useLetterStoreReady } from '@/store/useLetterStore';
import { useMembersStore } from '@/store/useMembersStore';
import { useSpace, useSpaceStore } from '@/store/useSpaceStore';

/** 쓰는 칸의 가장 작은 높이 (줄 수) */
const MIN_LINES = 9;

type Start = {
  anniversary: Anniversary;
  spaceId: string;
  me: string;
  /** 고치는 중인 편지 */
  before: Letter | null;
  target: { day: string; label: string };
};

/** 편지 쓰기: 편지지를 고르고, 쓰고, 봉투에 넣는다. letter가 있으면 봉투에 넣어 둔 것 고치기 */
export default function WriteLetterScreen() {
  const params = useLocalSearchParams<{
    id: string;
    space: string;
    letter?: string;
  }>();
  const [start, setStart] = useState<Start | 'none' | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const hydrated = useLetterStoreReady();

  // 이미 써 둔 날을 알아야 해서 받고 나서 시작한다 (다른 폰에서 썼을 수도 있다)
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const spaceId = params.space ?? '';
      const anniversary = useAnniversaryStore
        .getState()
        .bySpace[spaceId]?.find((a) => a.id === params.id);
      const me = useSpaceStore.getState().userId;
      if (!anniversary || !me) return setStart('none');
      try {
        const mine = (await fetchLetters(anniversary.id)).filter(
          (l) => l.author === me
        );
        if (cancelled) return;
        const now = Date.now();
        const before = mine.find((l) => l.id === params.letter) ?? null;
        const target = before
          ? { day: before.day, label: before.label }
          : letterTarget(
              anniversary,
              now,
              mine.map((l) => l.day)
            );
        const gone = params.letter && (!before || isOpen(before, now));
        setStart(
          !target || gone
            ? 'none'
            : { anniversary, spaceId, me, before, target }
        );
      } catch (e) {
        if (!cancelled) setError(e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [params.id, params.space, params.letter, attempt]);

  if (start && start !== 'none' && hydrated) return <LetterForm {...start} />;
  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-background">
      <NavBar title="편지 쓰기" />
      {start === 'none' ? (
        <EmptyState
          title={
            params.letter ? '이미 열린 편지예요' : '지금은 편지를 쓸 수 없어요'
          }
          description={
            params.letter
              ? '열린 편지는 고칠 수 없어요.'
              : '기념일이 지워졌거나 다가오는 날이 없어요.'
          }
        />
      ) : error ? (
        <ErrorState
          error={error}
          title="편지를 불러오지 못했어요"
          onRetry={() => {
            setError(null);
            setAttempt((n) => n + 1);
          }}
        />
      ) : (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator />
        </View>
      )}
    </SafeAreaView>
  );
}

function LetterForm({ anniversary, spaceId, me, before, target }: Start) {
  const [draft] = useState(() =>
    before ? undefined : useLetterStore.getState().drafts[anniversary.id]
  );
  const [now] = useState(() => Date.now());
  const [picking, setPicking] = useState(!before && !draft);
  const [paperKey, setPaperKey] = useState(
    before?.paper ?? draft?.paper ?? 'line'
  );
  const [body, setBody] = useState(before?.body ?? draft?.body ?? '');
  const [photo, setPhoto] = useState<LetterPhoto | null>(
    before?.photoPath
      ? { path: before.photoPath }
      : draft?.photoUri
        ? { uri: draft.photoUri }
        : null
  );
  const [papersOpen, setPapersOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [boxHeight, setBoxHeight] = useState(0);
  const [letterId] = useState(() => before?.id ?? randomUUID());
  // 이번에 고른 사진 파일들. 쓰지 않게 된 것은 나갈 때 지운다
  const picked = useRef<string[]>([]);
  const {
    keyboardHeight,
    scrollRef,
    onScroll,
    ensureFocusedVisible,
    setCaretBottom,
  } = useKeyboardAwareForm();

  const scale = useLetterScale();
  const [caret, setCaret] = useState(0);

  const count = useSpace(spaceId)?.memberCount ?? 0;
  const members = useMembersStore((s) => s.bySpace[spaceId]?.members);
  useEffect(() => {
    void useMembersStore.getState().load(spaceId, count);
  }, [spaceId, count]);
  const others = (members ?? []).filter((m) => !m.is_me);
  const toName = recipientName(others);

  const paper = paperOf(paperKey);
  const form = JSON.stringify({ body, paperKey, photo });
  const [initialForm] = useState(form);
  const text = cleanBody(body);
  const written = text.length > 0 || !!photo;

  const cleanPicked = (keep?: string | null) => {
    for (const uri of picked.current) if (uri !== keep) deletePhoto(uri);
    picked.current = [];
  };
  const saveDraft = () => {
    useLetterStore.getState().saveDraft(anniversary.id, {
      body,
      paper: paperKey,
      photoUri: photo?.uri ?? null,
    });
    cleanPicked(photo?.uri);
    trackStep('anniversary_letter', 'draft');
    showToast('임시 저장했어요. 이 휴대폰에서 이어 쓸 수 있어요');
  };
  const leave = useLeaveGuard({
    // 편지지만 고르고 나갈 때는 묻지 않는다
    dirty: form !== initialForm && (written || !!draft || !!before),
    saving,
    onDiscard: () => cleanPicked(),
    // 봉투에 넣어 둔 편지를 고칠 때는 임시 저장이 없다 (봉투에 있는 것이 그대로 남는다)
    keep: before ? undefined : { label: '임시 저장', onPress: saveDraft },
  });

  const addPhoto = async () => {
    try {
      const uri = await pickPhoto();
      if (!uri) return;
      picked.current.push(uri);
      setPhoto({ uri });
    } catch {
      showPhotoLoadError();
    }
  };

  const seal = async () => {
    setSaving(true);
    try {
      // 이름은 보낼 때 적는다. 아직 못 받았으면 받고 나서
      if (!members) await useMembersStore.getState().load(spaceId, count);
      const list = useMembersStore.getState().bySpace[spaceId]?.members;
      if (!list) throw new Error('no members');
      await saveLetter(
        {
          id: letterId,
          spaceId,
          anniversaryId: anniversary.id,
          author: me,
          ...target,
          body: text,
          paper: paperKey,
          toName: recipientName(list.filter((m) => !m.is_me)),
          fromName: senderName(list.find((m) => m.is_me)),
        },
        photo,
        before
      );
    } catch (e) {
      setSaving(false);
      if (e instanceof LetterOpenedError) {
        showAlert('이미 열린 편지예요', '열린 편지는 고칠 수 없어요.');
      } else {
        showAlert(
          '봉투에 넣지 못했어요',
          '연결을 확인하고 다시 눌러 주세요. 임시 저장해 두면 쓴 글이 사라지지 않아요.'
        );
      }
      return;
    }
    cleanPicked();
    if (!before) {
      useLetterStore.getState().dropDraft(anniversary.id);
      trackStep('anniversary_letter', 'sent');
    }
    showToast(
      isOpen(target, Date.now())
        ? '편지를 보냈어요'
        : `봉투에 넣었어요. ${dayName(target.day)} 아침 9시에 열려요`
    );
    leave();
  };

  const confirmSeal = () => {
    if (!isOpen(target, Date.now())) return void seal();
    showAlert(
      '지금 보낼까요?',
      '오늘이 그날이라 보내면 바로 열려요. 그 뒤에는 고칠 수 없어요.',
      [
        { text: '취소', style: 'cancel' },
        { text: '보내기', onPress: () => void seal() },
      ]
    );
  };

  if (picking) {
    return (
      <SafeAreaView edges={['top']} className="flex-1 bg-background">
        <NavBar title="편지지 고르기" />
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerClassName="gap-7 px-5 pb-8 pt-2"
        >
          {/* 봉투가 편지지 모서리에 걸쳐 있게 아래를 조금 비운다 */}
          <View className="pb-4">
            <View className="h-64 overflow-hidden rounded-3xl border border-border px-5 pt-5">
              <PaperBackground paper={paper} />
              {paper.rule ? (
                <View className="absolute bottom-0 left-0 right-0 top-5">
                  <Rules color={paper.rule} height={lineOf(1) * 7} unit={1} />
                </View>
              ) : null}
              <Text
                weight="600"
                allowFontScaling={false}
                style={[letterText(1, paper.ink), { fontSize: 19 }]}
              >
                {`${toName}에게`}
              </Text>
              <Text allowFontScaling={false} style={letterText(1, paper.ink)}>
                {'이런 편지지에 써요.\n봉투도 같이 바뀌어요.'}
              </Text>
            </View>
            <View
              className="absolute bottom-0 right-3"
              style={{ transform: [{ rotate: '-5deg' }] }}
            >
              <ClosedEnvelope paper={paper} width={122} />
            </View>
          </View>
          <PaperPicker value={paperKey} onChange={setPaperKey} />
        </ScrollView>
        <BottomBar>
          <Button label="이 편지지로 쓰기" onPress={() => setPicking(false)} />
        </BottomBar>
      </SafeAreaView>
    );
  }

  const line = lineOf(scale);
  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-background">
      <NavBar title={before ? '편지 고치기' : '편지 쓰기'} />
      <View className="flex-1" style={{ paddingBottom: keyboardHeight }}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          ref={scrollRef}
          onScroll={onScroll}
          scrollEventThrottle={16}
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="gap-3 px-5 pb-6 pt-1"
        >
          <View className="flex-row items-center gap-3">
            <PersonAvatar
              size={44}
              imagePath={others.length === 1 ? others[0].avatar_path : null}
            />
            <View className="flex-1 gap-0.5">
              <Text weight="600" size={17} numberOfLines={1}>
                {`${toName}에게`}
              </Text>
              <Text variant="muted" size={13}>
                {`${target.label} · ${opensText(target.day, now)}`}
              </Text>
            </View>
          </View>

          <View className="overflow-hidden rounded-3xl border border-border px-5 py-4">
            <PaperBackground paper={paper} />
            {photo ? (
              <View>
                <PhotoOnPaper photo={photo} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="사진 빼기"
                  hitSlop={8}
                  onPress={() => setPhoto(null)}
                  className="absolute right-0 top-2 h-9 w-9 items-center justify-center rounded-full bg-black/60 active:opacity-70"
                >
                  <Icon as={X} size={18} color="#FFFFFF" />
                </Pressable>
              </View>
            ) : null}
            <View onLayout={(e) => setBoxHeight(e.nativeEvent.layout.height)}>
              {paper.rule ? (
                <Rules color={paper.rule} height={boxHeight} unit={scale} />
              ) : null}
              {/* 커서까지의 글을 안 보이게 그려 커서가 있는 줄의 높이를 안다.
                  긴 편지의 가운데를 고칠 때 화면이 맨 아래로 튀지 않게 */}
              <Text
                aria-hidden
                pointerEvents="none"
                allowFontScaling={false}
                onLayout={(e) => {
                  setCaretBottom(e.nativeEvent.layout.height);
                  if (caret > 0) ensureFocusedVisible();
                }}
                className="absolute left-0 right-0 top-0 opacity-0"
                style={letterText(scale, paper.ink)}
              >
                {`${body.slice(0, caret)}\u200b`}
              </Text>
              <TextInput
                multiline
                // 바깥 화면이 스크롤되게 칸이 글만큼 늘어난다
                scrollEnabled={false}
                autoFocus={!before && !draft}
                allowFontScaling={false}
                value={body}
                onChangeText={setBody}
                onFocus={ensureFocusedVisible}
                onSelectionChange={(e) => setCaret(e.nativeEvent.selection.end)}
                maxLength={MAX_LETTER}
                accessibilityLabel="편지 내용"
                placeholder="전하고 싶은 말을 적어 보세요"
                placeholderTextColor={`${paper.ink}99`}
                textAlignVertical="top"
                style={[
                  fontStyle('400'),
                  letterText(scale, paper.ink),
                  {
                    minHeight: line * MIN_LINES,
                    padding: 0,
                    paddingTop: 0,
                    paddingBottom: 0,
                  },
                ]}
              />
            </View>
          </View>

          <View className="flex-row items-center gap-2">
            <Tool
              icon={Palette}
              label="편지지"
              selected={papersOpen}
              onPress={() => setPapersOpen(!papersOpen)}
            />
            <Tool
              icon={ImagePlus}
              label={photo ? '사진 바꾸기' : '사진'}
              onPress={() => void addPhoto()}
            />
            <Text variant="muted" size={13} className="flex-1 text-right">
              {`${body.length}/${MAX_LETTER}`}
            </Text>
          </View>
          {papersOpen ? (
            <PaperPicker compact value={paperKey} onChange={setPaperKey} />
          ) : null}
          <Text variant="muted" size={13}>
            {isOpen(target, now)
              ? '오늘이 그날이에요. 보내면 바로 전해져요.'
              : others.length > 1
                ? '이 공간 사람 모두에게 전해져요. 그날까지는 나만 볼 수 있어요.'
                : '그날까지는 나만 볼 수 있어요.'}
          </Text>
        </ScrollView>
        <BottomBar>
          <View className="flex-row gap-2">
            {before ? null : (
              <Button
                label="임시 저장"
                variant="soft"
                className="px-6"
                disabled={!written || saving}
                onPress={() => {
                  saveDraft();
                  leave();
                }}
              />
            )}
            <Button
              label={
                saving
                  ? '넣는 중…'
                  : isOpen(target, now)
                    ? '보내기'
                    : '봉투에 넣기'
              }
              className="flex-1"
              disabled={!text || saving}
              onPress={confirmSeal}
            />
          </View>
        </BottomBar>
      </View>
    </SafeAreaView>
  );
}

function PhotoOnPaper({ photo }: { photo: LetterPhoto }) {
  const [width, setWidth] = useState(0);
  const height = lineOf(1) * 7;
  return (
    <View
      style={{ height }}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      {width > 0 ? (
        <Polaroid
          // 사진을 바꾸면 앞 사진의 오류가 남지 않게
          key={photo.uri ?? photo.path}
          photo={photo}
          width={width}
          height={height}
        />
      ) : null}
    </View>
  );
}

function Tool({
  icon,
  label,
  selected,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  selected?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={selected === undefined ? {} : { expanded: selected }}
      hitSlop={4}
      onPress={onPress}
      className={cn(
        'h-10 flex-row items-center gap-1.5 rounded-full border px-4 bg-accent active:opacity-70',
        selected ? 'border-primary' : 'border-transparent'
      )}
    >
      <Icon as={icon} size={16} />
      <Text weight="600" size={13}>
        {label}
      </Text>
    </Pressable>
  );
}
