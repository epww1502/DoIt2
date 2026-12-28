import { showAlert } from '@/lib/dialog';
import { pingServer } from '@/lib/connection';
import { errorMessage, showErrorAlert } from '@/lib/errors';
import { MY_SPACE } from '@/lib/onboarding';
import {
  blockUser,
  REPORT_REASONS,
  reportContent,
  type ReportReason,
} from '@/lib/supabase/social';
import { useAnniversaryStore } from '@/store/useAnniversaryStore';
import { LOCAL_KEY, useBucketStore } from '@/store/useBucketStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { type Space, useSpaceStore } from '@/store/useSpaceStore';

/** 공간을 만들 때 고를 수 있는 이모지 (화면에는 constants/spaceIcon.ts의 선 아이콘으로 보인다) */
export const SPACE_EMOJIS = [
  '✨',
  '🧑‍🤝‍🧑',
  '👯',
  '👨‍👩‍👧',
  '🍻',
  '🏕️',
  '🎒',
  '🐶',
  '🌈',
  '🌱',
];

/** '나만 보기'에 남아 있는 것 */
function localThings() {
  const { spaceId, items, cache } = useBucketStore.getState();
  const local = spaceId === null ? items : (cache[LOCAL_KEY] ?? []);
  const anniversaries = useAnniversaryStore.getState().bySpace[LOCAL_KEY] ?? [];
  const ids = new Set(anniversaries.map((a) => a.id));
  return {
    items: local.length,
    anniversaries: anniversaries.length,
    /** 기념일에 이어 둔 것이 있는지 */
    linked: local.some((it) => it.anniversary && ids.has(it.anniversary.id)),
  };
}

export type LocalMove = { items: boolean; anniversaries: boolean };

/**
 * '나만 보기'에서 무엇을 옮길지 물어본다. 둘 다 있으면 기념일도 같이 옮길지 고르게 한다.
 * 옮기지 않기로 하면 null.
 */
export function askLocalMove(texts: {
  title: string;
  /** what: '버킷리스트 3개와 기념일 1개' */
  message: (what: string) => string;
  /** 버튼에 쓸 말 (옮기기, 백업하기) */
  verb: string;
  cancel: string;
}): Promise<LocalMove | null> {
  const { items, anniversaries, linked } = localThings();
  if (items + anniversaries === 0) return Promise.resolve(null);
  const both = items > 0 && anniversaries > 0;
  const what = [
    items > 0 ? `버킷리스트 ${items}개` : null,
    anniversaries > 0 ? `기념일 ${anniversaries}개` : null,
  ]
    .filter(Boolean)
    .join('와 ');
  const note =
    both && linked ? ' 기념일을 두고 가면 서로 이어 둔 연결은 풀려요.' : '';
  return new Promise((resolve) =>
    showAlert(
      texts.title,
      texts.message(what) + note,
      [
        {
          text: texts.cancel,
          style: 'cancel',
          onPress: () => resolve(null),
        },
        // 버튼이 3개면 거꾸로 쌓여서 '모두'가 맨 위에 보인다
        ...(both
          ? [
              {
                text: `버킷리스트만 ${texts.verb}`,
                onPress: () => resolve({ items: true, anniversaries: false }),
              },
            ]
          : []),
        {
          text: both ? `모두 ${texts.verb}` : texts.verb,
          onPress: () =>
            resolve({ items: items > 0, anniversaries: anniversaries > 0 }),
        },
      ],
      { cancelable: false }
    )
  );
}

/** 옮기는 일은 한 번에 하나씩 (저절로 올리기와 버튼이 겹치면 두 공간에 올라갈 수 있다) */
let moving: Promise<unknown> = Promise.resolve();
function oneAtATime<T>(run: () => Promise<T>): Promise<T> {
  const next = moving.then(run, run);
  moving = next.catch(() => {});
  return next;
}

/** 고른 것을 공간으로 옮긴다. 못 옮긴 것은 '나만 보기'에 남고, 무엇이 남았는지 담은 Error를 던진다 */
async function moveLocal(spaceId: string, move: LocalMove) {
  let anniversariesMoved = false;
  try {
    // 기념일을 먼저 옮긴다. 가볍고, 버킷리스트를 못 올렸을 때 다시 하면 연결이 이어진다
    if (move.anniversaries) {
      await useAnniversaryStore.getState().moveLocalTo(spaceId);
      anniversariesMoved = true;
    }
    if (move.items) await useBucketStore.getState().moveLocalTo(spaceId);
  } catch (e) {
    const left = anniversariesMoved
      ? "기념일은 옮겼고, 버킷리스트는 '나만 보기'에 그대로 남아 있어요."
      : "'나만 보기'에 그대로 남아 있어요.";
    throw new Error(`${errorMessage(e)} ${left}`);
  }
}

/** 들어간 공간을 바로 보여준다 */
async function showSpace(spaceId: string) {
  useSettingsStore.getState().setAllSpaces(false);
  await useBucketStore
    .getState()
    .switchSpace(spaceId)
    .catch(() => {});
}

/**
 * 새로 만들거나 들어간 공간으로 이동한다.
 * '나만 보기'에 담은 것이나 기념일이 있으면 이 공간으로 옮길지 물어본다.
 */
export async function enterSpace(spaceId: string, spaceName: string) {
  const move = await askLocalMove({
    title: "'나만 보기'를 옮길까요?",
    message: (what) =>
      `이 휴대폰에만 있던 ${what}를 '${spaceName}'에 올려요. 이 공간 사람은 모두 볼 수 있어요.`,
    verb: '옮기기',
    cancel: '그대로 두기',
  });
  if (move) {
    try {
      await oneAtATime(() => moveLocal(spaceId, move));
    } catch (e) {
      showAlert('옮기지 못했어요', (e as Error).message);
    }
  }
  await showSpace(spaceId);
}

/**
 * '나만 보기'를 서버에 백업한다: 개인 공간(이미 있으면 그 공간)에 고른 것을 올리고 그 공간으로 넘어간다.
 * 그 뒤로 담는 것은 공간이라 저절로 서버에 저장된다. 실패하면 보여줄 문구를 담은 Error를 던진다.
 */
export async function backupLocal(move: LocalMove) {
  const space = await oneAtATime(async () => {
    const mine = await personalSpace();
    await moveLocal(mine.id, move);
    return mine;
  });
  await showSpace(space.id);
}

/** 내 개인 공간. 없으면 만든다 */
async function personalSpace() {
  const { spaces, createSpace } = useSpaceStore.getState();
  return (
    spaces.find((s) => s.is_personal) ??
    (await createSpace(MY_SPACE.name, MY_SPACE.emoji, true))
  );
}

/**
 * '나만 보기'에 있는 것을 묻지 않고 개인 공간(서버)으로 옮긴다 (components/sync/LocalUpload.tsx).
 * 못 올린 것은 폰에 그대로 두고 다음에 다시 한다. '나만 보기'를 보고 있었으면 그 공간을 보여준다.
 */
export function uploadLocal(): Promise<void> {
  return oneAtATime(async () => {
    const before = localThings();
    if (before.items + before.anniversaries === 0) return;
    // 지난번에 만들어 놓고 답을 못 받은 공간이 있을 수 있어 목록부터 다시 받는다 (공간이 늘지 않게)
    await useSpaceStore.getState().refreshSpaces();
    const { id } = await personalSpace();
    try {
      await moveLocal(id, { items: true, anniversaries: true });
    } catch (e) {
      // 인터넷 문제면 다음에. 아니면 못 올리는 것 하나가 나머지를 막지 않게 하나씩 올린다
      if (!(await pingServer())) throw e;
      const { spaceId, items, cache } = useBucketStore.getState();
      const local = spaceId === null ? items : (cache[LOCAL_KEY] ?? []);
      for (const it of local) {
        await useBucketStore
          .getState()
          .moveLocalTo(id, it.id)
          .catch((err) => console.warn('[local] item upload failed', err));
      }
    }
    const after = localThings();
    const moved =
      after.items < before.items || after.anniversaries < before.anniversaries;
    if (moved && useBucketStore.getState().spaceId === null) {
      await useBucketStore
        .getState()
        .switchSpace(id)
        .catch(() => {});
    }
  });
}

/** 나가면 서버가 아직 안 열린 내 편지를 지운다. 편지는 기념일이 있는 공간에만 있다 */
const SEALED_NOTE = '봉투에 넣어 둔 기념일 편지가 있으면 지워져요.';
const hasAnniversary = (spaceId: string) =>
  (useAnniversaryStore.getState().bySpace[spaceId]?.length ?? 0) > 0;

/**
 * 공간에서 나가기 (확인을 받고). 보고 있던 공간이면 '나만 보기'로 돌아간다.
 * 나갔으면 onLeft를 부른다.
 */
export function confirmLeaveSpace(space: Space, onLeft?: () => void) {
  const { userId } = useSpaceStore.getState();
  const detail =
    space.memberCount <= 1
      ? '마지막 멤버라서, 나가면 이 공간의 버킷리스트와 기록이 모두 지워져요.'
      : space.owner_id === userId
        ? '공간장은 가장 먼저 들어온 멤버에게 넘어가요. 다시 들어오려면 초대 코드가 필요해요.'
        : '다시 들어오려면 초대 코드가 필요해요.';
  const letters =
    space.memberCount > 1 && hasAnniversary(space.id) ? ` ${SEALED_NOTE}` : '';
  showAlert(`'${space.name}'에서 나갈까요?`, `${detail}${letters}`, [
    { text: '취소', style: 'cancel' },
    {
      text: '나가기',
      style: 'destructive',
      onPress: async () => {
        try {
          await useSpaceStore.getState().leaveSpace(space.id);
          if (useBucketStore.getState().spaceId === space.id) {
            await useBucketStore.getState().switchSpace(null);
          }
          onLeft?.();
        } catch (e) {
          showAlert(e instanceof Error ? e.message : '나가지 못했어요');
        }
      },
    },
  ]);
}

/** 여러 공간에서 한 번에 나가기 (확인을 받고). 다 나갔으면 onLeft */
export function confirmLeaveSpaces(spaces: Space[], onLeft?: () => void) {
  const { userId } = useSpaceStore.getState();
  const lastOnes = spaces.filter((s) => s.memberCount <= 1).length;
  const owned = spaces.filter(
    (s) => s.memberCount > 1 && s.owner_id === userId
  ).length;
  const notes = [
    lastOnes > 0
      ? `${lastOnes}개는 마지막 멤버라서 버킷리스트와 기록이 모두 지워져요.`
      : null,
    owned > 0
      ? `공간장인 ${owned}개는 가장 먼저 들어온 멤버에게 공간장이 넘어가요.`
      : null,
    '다시 들어오려면 초대 코드가 필요해요.',
    spaces.some((s) => s.memberCount > 1 && hasAnniversary(s.id))
      ? SEALED_NOTE
      : null,
  ].filter(Boolean);

  showAlert(`${spaces.length}개 공간에서 나갈까요?`, notes.join(' '), [
    { text: '취소', style: 'cancel' },
    {
      text: '나가기',
      style: 'destructive',
      onPress: async () => {
        const failed: string[] = [];
        for (const space of spaces) {
          try {
            await useSpaceStore.getState().leaveSpace(space.id);
            if (useBucketStore.getState().spaceId === space.id) {
              await useBucketStore.getState().switchSpace(null);
            }
          } catch {
            failed.push(space.name);
          }
        }
        if (failed.length > 0) {
          showAlert(
            '일부 공간에서 나가지 못했어요',
            `${failed.join(', ')} · 잠시 후 다시 시도해주세요.`
          );
        }
        onLeft?.();
      },
    },
  ]);
}

/**
 * 신고 사유를 골라 신고한다 (App Store 1.2). 운영자가 24시간 안에 확인한다.
 * comment나 letter가 있으면 그것을, 없으면 사람을 신고한다.
 */
export function askReport(report: {
  spaceId: string;
  targetUserId: string;
  name: string;
  comment?: { id: string; body: string };
  letter?: { id: string; body: string };
  /** 신고 뒤 차단까지 하면 부른다 (목록을 다시 받게) */
  onBlocked?: () => void;
}) {
  const { onBlocked, ...target } = report;
  const send = (reason: ReportReason) =>
    reportContent({ ...target, reason })
      .then(() =>
        showAlert(
          '신고했어요',
          '24시간 안에 확인하고 조치할게요. 더 보고 싶지 않다면 차단할 수도 있어요.',
          [
            { text: '닫기', style: 'cancel' },
            {
              text: '차단하기',
              style: 'destructive',
              onPress: () =>
                askBlock(report.targetUserId, report.name, onBlocked),
            },
          ]
        )
      )
      .catch((e) => showErrorAlert('신고하지 못했어요', e));
  showAlert(
    report.comment
      ? '댓글을 신고할까요?'
      : report.letter
        ? '편지를 신고할까요?'
        : `${report.name}님을 신고할까요?`,
    report.letter
      ? '편지 내용이 운영자에게 전달돼요. 신고 이유를 골라주세요.'
      : '신고 이유를 골라주세요.',
    [
      // 버튼이 3개 이상이면 팝업이 거꾸로 쌓으므로 뒤집어 넘겨 위에서부터 이 순서로 보이게 한다
      ...[...REPORT_REASONS].reverse().map((r) => ({
        text: r.label,
        onPress: () => void send(r.value),
      })),
      { text: '취소', style: 'cancel' as const },
    ]
  );
}

/** 차단하면 그 사람의 댓글과 편지가 나에게 안 보인다. 멤버 목록에서 풀 수 있다 */
export function askBlock(userId: string, name: string, onBlocked?: () => void) {
  showAlert(
    `${name}님을 차단할까요?`,
    '차단하면 이 사람의 댓글과 편지가 보이지 않아요. 공간 멤버 목록에서 언제든 풀 수 있어요.',
    [
      { text: '취소', style: 'cancel' },
      {
        text: '차단하기',
        style: 'destructive',
        onPress: () =>
          blockUser(userId)
            .then(onBlocked)
            .catch((e) => showErrorAlert('차단하지 못했어요', e)),
      },
    ]
  );
}
