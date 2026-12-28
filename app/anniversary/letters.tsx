import { router, useLocalSearchParams } from 'expo-router';
import { ChevronRight, Eye } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, ErrorState, Icon, NavBar, Text } from '@/components/atoms';
import { EmptyState } from '@/components/bucket/EmptyState';
import { FieldLabel } from '@/components/bucket/FieldLabel';
import { ClosedEnvelope } from '@/components/letter/Envelope';
import { useLetters } from '@/hooks/useLetters';
import {
  dayName,
  isOpen,
  isStray,
  letterTarget,
  opensText,
  paperOf,
  type Letter,
} from '@/lib/anniversary/letter';
import type { Anniversary } from '@/lib/anniversary/types';
import { showAlert } from '@/lib/dialog';
import { deleteLetter, moveLetter } from '@/lib/supabase/letters';
import { showToast } from '@/lib/toast';
import { useAnniversaryStore } from '@/store/useAnniversaryStore';
import { useLetterStore } from '@/store/useLetterStore';
import { useSpace, useSpaceStore } from '@/store/useSpaceStore';

/**
 * 기념일의 편지: 이번에 쓰는 내 편지와, 주고받은 편지.
 * 옆 사람이 화면을 같이 볼 수 있어서 써 둔 편지는 봉투로 가려 두고, 눌러야 내용이 보인다.
 */
export default function LettersScreen() {
  const { id, space: spaceId = '' } = useLocalSearchParams<{
    id: string;
    space: string;
  }>();
  const anniversary = useAnniversaryStore((s) =>
    s.bySpace[spaceId]?.find((a) => a.id === id)
  );
  const { letters, error, reload } = useLetters(id);
  // 화면을 연 때를 기준으로 (열리는 순간을 넘기면 다시 들어올 때 바뀐다)
  const [now] = useState(() => Date.now());

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-background">
      <NavBar title="편지" />
      {!anniversary ? (
        <EmptyState
          title="지워진 기념일이에요"
          description="같은 공간 사람이 지웠을 수 있어요."
        />
      ) : letters ? (
        <Letters
          anniversary={anniversary}
          spaceId={spaceId}
          letters={letters}
          now={now}
          reload={reload}
        />
      ) : error ? (
        <ErrorState
          error={error}
          title="편지를 불러오지 못했어요"
          onRetry={() => void reload()}
        />
      ) : (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator />
        </View>
      )}
    </SafeAreaView>
  );
}

function Letters({
  anniversary,
  spaceId,
  letters,
  now,
  reload,
}: {
  anniversary: Anniversary;
  spaceId: string;
  letters: Letter[];
  now: number;
  reload: () => Promise<void>;
}) {
  const me = useSpaceStore((s) => s.userId);
  const alone = (useSpace(spaceId)?.memberCount ?? 0) < 2;
  const draft = useLetterStore((s) => s.drafts[anniversary.id]);
  const mine = letters.filter((l) => l.author === me);
  const sealed = mine.filter((l) => !isOpen(l, now)).at(-1);
  const opened = letters.filter((l) => isOpen(l, now));
  const received = opened.filter((l) => l.author !== me);
  const sent = opened.filter((l) => l.author === me);
  const target = letterTarget(
    anniversary,
    now,
    mine.map((l) => l.day)
  );

  const write = (letterId?: string) =>
    router.push({
      pathname: '/anniversary/letter-write',
      params: {
        id: anniversary.id,
        space: spaceId,
        ...(letterId ? { letter: letterId } : {}),
      },
    });

  const move = async (letter: Letter, day: string, label: string) => {
    try {
      await moveLetter(letter.id, day, label);
      showToast(`${dayName(day)}에 열리게 옮겼어요`);
    } catch {
      showAlert('옮기지 못했어요', '연결을 확인하고 다시 눌러 주세요.');
    }
    await reload();
  };

  const remove = (letter: Letter) =>
    showAlert('이 편지를 지울까요?', '바로 지워지고 되돌릴 수 없어요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '지우기',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteLetter(letter);
          } catch {
            showAlert('지우지 못했어요', '연결을 확인하고 다시 해 주세요.');
          }
          await reload();
        },
      },
    ]);

  const dropDraft = () =>
    showAlert('쓰던 편지를 지울까요?', '되돌릴 수 없어요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '지우기',
        style: 'destructive',
        onPress: () => useLetterStore.getState().dropDraft(anniversary.id),
      },
    ]);

  // 봉투에 넣은 뒤 기념일 날짜가 바뀌었으면 옮길지 묻는다
  const moveTo = sealed && isStray(sealed, anniversary) ? target : null;

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerClassName="gap-6 px-5 pb-10 pt-2"
    >
      {sealed ? (
        <Panel>
          <ClosedEnvelope paper={paperOf(sealed.paper)} width={148} />
          <Heading
            title="봉투에 넣어 뒀어요"
            hint={
              moveTo
                ? `기념일 날짜가 바뀌었어요.\n편지는 ${opensText(sealed.day, now)}`
                : opensText(sealed.day, now)
            }
          />
          {moveTo ? (
            <Button
              label={`${dayName(moveTo.day)}로 옮기기`}
              size="md"
              className="self-stretch"
              onPress={() => void move(sealed, moveTo.day, moveTo.label)}
            />
          ) : null}
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              router.push({
                pathname: '/anniversary/letter',
                params: { id: sealed.id },
              })
            }
            className="h-11 flex-row items-center justify-center gap-1.5 self-stretch rounded-full bg-accent active:opacity-70"
          >
            <Icon as={Eye} size={16} className="text-primary" />
            <Text weight="600" size={15}>
              내용 보기
            </Text>
          </Pressable>
          <TwoLinks
            left="고치기"
            right="지우기"
            onLeft={() => write(sealed.id)}
            onRight={() => remove(sealed)}
          />
        </Panel>
      ) : draft && target && !alone ? (
        <Panel>
          <Heading
            title="쓰던 편지가 있어요"
            hint="이 휴대폰에만 있어요. 봉투에 넣어야 그날 전해져요"
          />
          <Button
            label="이어 쓰기"
            className="self-stretch"
            onPress={() => write()}
          />
          <TwoLinks right="지우기" onRight={dropDraft} />
        </Panel>
      ) : (
        <Panel>
          <ClosedEnvelope paper={paperOf('heart')} width={120} />
          <Heading
            title={
              alone
                ? '아직 받을 사람이 없어요'
                : target
                  ? `${target.label}에 열리는 편지`
                  : '다가오는 날이 없어요'
            }
            hint={
              alone
                ? '같은 공간에 누가 들어오면 편지를 쓸 수 있어요'
                : target
                  ? isOpen(target, now)
                    ? '오늘이 그날이에요. 보내면 바로 열려요'
                    : `${opensText(target.day, now)}.\n그때까지 상대에게는 보이지 않아요`
                  : '지난 기념일에는 편지를 쓸 수 없어요'
            }
          />
          {target && !alone ? (
            <Button
              label="편지 쓰기"
              className="self-stretch"
              onPress={() => write()}
            />
          ) : null}
        </Panel>
      )}

      {received.length > 0 ? (
        <View>
          <FieldLabel>받은 편지</FieldLabel>
          <LetterRows letters={received} />
        </View>
      ) : null}
      {sent.length > 0 ? (
        <View>
          <FieldLabel>보낸 편지</FieldLabel>
          <LetterRows letters={sent} mine />
        </View>
      ) : null}
    </ScrollView>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  return (
    <View className="items-center gap-4 rounded-3xl border border-border bg-card px-5 pb-4 pt-7">
      {children}
    </View>
  );
}

function Heading({ title, hint }: { title: string; hint: string }) {
  return (
    <View className="items-center gap-1.5">
      <Text weight="600" size={18} className="text-center">
        {title}
      </Text>
      <Text variant="muted" size={14} className="text-center">
        {hint}
      </Text>
    </View>
  );
}

function TwoLinks({
  left,
  right,
  onLeft,
  onRight,
}: {
  left?: string;
  right: string;
  onLeft?: () => void;
  onRight: () => void;
}) {
  return (
    <View className="flex-row justify-center gap-2">
      {[
        { label: left, onPress: onLeft },
        { label: right, onPress: onRight },
      ].map(({ label, onPress }) =>
        label ? (
          <Pressable
            key={label}
            accessibilityRole="button"
            onPress={onPress}
            className="h-11 justify-center px-4 active:opacity-60"
          >
            <Text weight="600" size={14} className="text-muted-foreground">
              {label}
            </Text>
          </Pressable>
        ) : null
      )}
    </View>
  );
}

function LetterRows({
  letters,
  mine = false,
}: {
  letters: Letter[];
  mine?: boolean;
}) {
  const seen = useLetterStore((s) => s.opened);
  return (
    <View className="overflow-hidden rounded-2xl border border-border bg-card">
      {letters.map((letter, i) => {
        const who = mine
          ? `${letter.toName}에게`
          : letter.fromName
            ? `${letter.fromName} 님이 보냈어요`
            : dayName(letter.day);
        const fresh = !mine && !seen.includes(letter.id);
        return (
          <Pressable
            key={letter.id}
            accessibilityRole="button"
            accessibilityLabel={`${letter.label} 편지, ${who}${fresh ? ', 아직 안 열어 봤어요' : ''}`}
            onPress={() =>
              router.push({
                pathname: '/anniversary/letter',
                params: { id: letter.id },
              })
            }
            className={`flex-row items-center gap-3 px-4 py-3 active:opacity-70 ${
              i > 0 ? 'border-t border-border' : ''
            }`}
          >
            <ClosedEnvelope paper={paperOf(letter.paper)} width={44} />
            <View className="flex-1 gap-0.5">
              <Text weight="600" size={15} numberOfLines={1}>
                {letter.label}
              </Text>
              <Text variant="muted" size={13} numberOfLines={1}>
                {`${letter.day.slice(0, 4)}년 ${dayName(letter.day)} · ${who}`}
              </Text>
            </View>
            {fresh ? (
              <View className="h-2 w-2 rounded-full bg-primary" />
            ) : null}
            <Icon
              as={ChevronRight}
              size={18}
              className="text-muted-foreground"
            />
          </Pressable>
        );
      })}
    </View>
  );
}
