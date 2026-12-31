import AsyncStorage from '@react-native-async-storage/async-storage';
import dayjs from 'dayjs';
import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { type LocalTrashed, splitTrash } from '@/lib/bucket/localTrash';
import { deletePhoto } from '@/lib/bucket/photo';
import { mergeUploadedItem } from '@/lib/bucket/uploadMerge';
import {
  DEFAULT_SETTING,
  itemPhotos,
  recordPhotos,
  withRecordPhotos,
  type BucketInput,
  type BucketItem,
  type DoneRecord,
  type ItemReview,
  type RecordPhoto,
  applyTodoOps,
  copiedTodos,
  itemTodos,
  newTodoId,
  nextRestUntil,
  type TodoOp,
  type AnniversaryLink,
  type GoalRemind,
  DEFAULT_GOAL_REMIND,
} from '@/lib/bucket/types';
import {
  canRetryUpload,
  isNetworkError,
  isServerRejection,
  noteFailure,
  useConnectionStore,
} from '@/lib/connection';
import { celebrateChristmas } from '@/lib/christmas';
import { groupByTodos } from '@/lib/bucket/assignees';
import { reportError } from '@/lib/errorReport';
import { notifySpace } from '@/lib/push';
import * as remote from '@/lib/supabase/bucketRemote';
import { restUntilFor, type LinkMove } from '@/lib/anniversary/link';
import { showToast } from '@/lib/toast';
import { trashItems } from '@/lib/trash';
import { myReview, reviewPhotos } from '@/lib/bucket/reviews';
import type {
  BucketItemRow,
  ItemReviewRow,
} from '@/lib/supabase/database.types';
import {
  pendingFor,
  useOutboxStore,
  type OutboxEntry,
} from '@/store/useOutboxStore';
import { useSpaceStore } from '@/store/useSpaceStore';

/** '나만 보기'(공간 없음) 목록을 담는 캐시 키 */
export const LOCAL_KEY = 'local';

const cacheKey = (spaceId: string | null) => spaceId ?? LOCAL_KEY;

/**
 * 버킷리스트 저장소.
 * - 공간을 고르지 않았으면(spaceId null) '나만 보기': 이 휴대폰에만 저장한다.
 * - 공간을 고르면 그 공간의 목록을 보여준다. 휴대폰에 먼저 반영하고 서버에도 쓴다.
 *   서버가 기준이고, 휴대폰 캐시(공간별)는 앱을 켰을 때 바로 보여주기 위한 사본이다.
 * - 서버에 쓰는 변경은 모두 대기열(useOutboxStore)에 먼저 넣고 바로 올린다.
 *   오프라인이면 대기열에 남았다가 다시 연결될 때 올라가고, 그 전까지는 서버 목록이 덮어쓰지 않는다.
 */
type BucketState = {
  /** 지금 보고 있는 공간. null이면 나만 보기 */
  spaceId: string | null;
  /** 지금 공간의 항목 */
  items: BucketItem[];
  /** 다른 공간 항목 사본 (공간을 바꿀 때 바로 보여주려고) */
  cache: Record<string, BucketItem[]>;
  /** '나만 보기'에서 지운 것 (48시간. 공간 휴지통은 서버에 있다) */
  localTrash: LocalTrashed[];
  /** 지금 공간 목록을 서버에서 받는 중인지, 실패했는지 (휴대폰에 저장하지 않는다) */
  sync: { status: 'idle' | 'loading' | 'error'; error: unknown };
  /** 전체 보기: 나머지 공간들을 받는 중인지, 못 받은 공간들 (휴대폰에 저장하지 않는다) */
  othersSync: { status: 'idle' | 'loading'; failed: string[] };

  addItem: (input: BucketInput) => string;
  /** 여러 개를 한 번에 담는다 (함께한 것 다시 담기). 입력 순서대로 맨 위에 쌓인다 */
  addItems: (inputs: BucketInput[]) => string[];
  /**
   * 담지 않고 바로 해낸 것으로 남긴다 (바로 기록하기). 상대에게는 '담았어요' 없이 기록 알림만 간다.
   * photos는 내 사진
   */
  addDone: (
    input: BucketInput,
    record: DoneRecord,
    photos: RecordPhoto[]
  ) => Promise<string>;
  /**
   * 다른 곳(공간 id, null이면 '나만 보기')에 담는다. 지금 보고 있는 곳이면 addItems와 같다.
   * 공간이면 서버 저장이 끝날 때까지 기다린다 (실패하면 던진다)
   */
  addItemsTo: (target: string | null, inputs: BucketInput[]) => Promise<void>;
  /** 바꿀 칸만 넘겨도 된다 */
  updateItem: (id: string, input: Partial<BucketInput>) => void;
  /** 가까운 곳들을 같은 날로 잡는다. ids는 도는 순서 */
  planDay: (ids: string[], date: string) => void;
  /** '매년 하기'로 다음 해 것이 된 항목을 다음 해 기념일에 잇는다 (한 달 전까지는 목록에서 쉰다) */
  planNextYear: (
    id: string,
    anniversary: AnniversaryLink,
    remind: GoalRemind[]
  ) => void;
  /** 기념일 날짜를 바꿔서 연결된 것을 함께 옮긴다 (하나하나 알리지 않는다) */
  followAnniversary: (moves: LinkMove[]) => void;
  /**
   * 할 것 하나를 체크하거나 푼다 / 할 것을 하나 더한다.
   * 공간에서는 목록 전체 대신 이 변경만 서버에 보내서, 동시에 체크해도 서로 지우지 않는다
   */
  checkTodo: (
    itemId: string,
    todoId: string,
    done: boolean,
    /** 지금 보는 곳이 아닌 공간의 항목이면 그 공간 (전체 보기) */
    spaceId?: string
  ) => void;
  /** 할 것을 맡을 사람을 정한다 (빈 목록이면 없앤다). 새로 맡은 사람에게만 알린다 */
  assignTodo: (itemId: string, todoId: string, userIds: string[]) => void;
  addTodo: (itemId: string, text: string) => void;
  /** 여러 개를 한 번에 휴지통으로 옮긴다 (사진은 휴지통에서 사라질 때 지운다) */
  removeItems: (ids: string[]) => void;
  /** '나만 보기' 휴지통에서 되살린다. 시간이 지나 없으면 false */
  restoreLocal: (id: string) => boolean;
  /** '나만 보기' 휴지통에서 영영 지운다 (사진 파일도) */
  removeLocalForever: (ids: string[]) => void;
  /** '나만 보기' 휴지통에서 48시간 지난 것을 치운다 */
  purgeLocalTrash: () => void;
  /**
   * 사진이 새로 바뀌었으면 서버에 올린 뒤 저장한다.
   * 공간: record의 사진은 기록에 함께 붙은 예전 사진, myPhotos는 내가 올린 사진 (내 평가에 붙는다)
   * '매년 하기'라서 다음 해 것을 새로 담았으면 그 항목의 id를 돌려준다
   */
  recordDone: (
    id: string,
    record: DoneRecord,
    myPhotos?: RecordPhoto[]
  ) => Promise<string | null>;
  /**
   * 공간: 내 평가만 따로 남기거나 건너뛴다 (rating null이면 건너뜀).
   * 다른 사람이 먼저 기록한 항목에서 쓴다. 날짜·사진은 그대로 둔다
   */
  saveMyReview: (
    id: string,
    review: { rating: number | null; review: string; photos?: RecordPhoto[] }
  ) => void;
  /**
   * 해낸 기록을 지운다. '나만 보기'는 버킷리스트로 돌린다.
   * 공간은 내 평가만 지우고, 아무도 평가가 안 남으면 기록(날짜·사진)도 지워 버킷리스트로 돌린다
   */
  clearDone: (id: string) => void;
  /** 여러 개의 기록을 한 번에 지운다 (항목은 버킷리스트로 돌아간다) */
  clearDoneMany: (ids: string[]) => void;

  /** 보고 있는 공간을 바꾼다. 캐시를 먼저 보여주고 서버에서 받아온다 */
  switchSpace: (spaceId: string | null) => Promise<void>;
  /** 서버에 묻지 않고, 폰에 저장해 둔 그 공간 목록으로 바꾸기만 한다 */
  showSpace: (spaceId: string | null) => void;
  /** '나만 보기'에 있던 항목·사진을 공간으로 옮긴다. onlyId를 주면 그것 하나만 */
  moveLocalTo: (spaceId: string, onlyId?: string) => Promise<void>;
  /** 이 폰에 있는 모든 목록·기록·사진을 지운다 (계정 삭제 때) */
  resetAll: () => void;
  /** 지금 공간을 서버에서 다시 받아온다 (대기 중인 변경을 먼저 올린다) */
  pull: () => Promise<void>;
  /** 전체 보기: 지금 보고 있지 않은 공간들의 목록을 받아 캐시에 넣는다 (못 받아도 던지지 않는다) */
  pullOthers: (spaceIds: string[]) => Promise<void>;
  /** 대기열에 남은 변경을 서버에 올린다. 다 올라가면 true */
  flushPending: () => Promise<boolean>;
  /** 실시간: 다른 사람(또는 나)이 바꾼 행 반영 */
  applyRemoteRow: (row: BucketItemRow) => void;
  applyRemoteDelete: (id: string) => void;
  /** 실시간: 댓글이 달리거나 지워지면 목록의 댓글 수를 바꾼다 */
  bumpCommentCount: (itemId: string, delta: number) => void;
  /** 실시간: 누가 평가를 남기거나 고치거나 지웠다 */
  applyRemoteReview: (row: ItemReviewRow) => void;
  applyRemoteReviewDelete: (old: {
    item_id?: string;
    user_id?: string;
  }) => void;
};

/** v1(장소만 있던 때) 데이터 모양 */
type V1Place = Omit<BucketItem, 'kind' | 'done' | 'setting'> & {
  visit: DoneRecord | null;
};

/** v2(실내/실외가 없던 때) 데이터 모양 */
type V2Item = Omit<BucketItem, 'setting'>;

type Persisted = {
  spaceId: string | null;
  cache: Record<string, BucketItem[]>;
  /** 예전에 저장한 데이터에는 없다 */
  localTrash?: LocalTrashed[];
};

/** 서버가 잠깐 이상해서 사진을 못 올렸다. 그 항목만 대기열에 남기고 다른 변경은 계속 올린다 */
class PhotoHeld extends Error {}

/**
 * 이미 올린 폰 사진 → 서버 경로 (앱을 켜 둔 동안).
 * 여러 장 중 뒤의 것이 실패해 다시 올릴 때, 앞의 것을 또 올려 저장소에 남는 사진이 생기지 않게 한다
 */
const uploadedPaths = new Map<string, string>();

/**
 * 휴대폰 사진 중 아직 서버에 없는 것을 올린다 (실패한 사진은 경로 없이 남는다).
 * fromQueue(대기열)면 다시 해 볼 만한 실패는 던진다: 인터넷 문제는 그대로, 서버 문제는 PhotoHeld로.
 * (그냥 넘어가면 서버에 사진 없이 저장되고, 목록을 다시 받을 때 이 폰에서도 사진이 사라진다)
 * 파일이 없어지는 등 다시 해도 안 되는 사진은 붙잡지 않고 알려 준다.
 */
async function withUploadedPhoto(
  done: DoneRecord | null,
  spaceId: string,
  fromQueue = false
): Promise<DoneRecord | null> {
  if (!done) return done;
  const photos = recordPhotos(done);
  const uploaded = await uploadPhotos(photos, spaceId, fromQueue);
  return uploaded === photos ? done : withRecordPhotos(done, uploaded);
}

/** 사진 목록 중 아직 서버에 없는 것을 올린다. 올릴 게 없으면 받은 목록 그대로 */
async function uploadPhotos(
  photos: RecordPhoto[],
  spaceId: string,
  fromQueue: boolean
): Promise<RecordPhoto[]> {
  if (!photos.some((p) => p.uri && !p.path)) return photos;
  const uploaded: RecordPhoto[] = [];
  let lost = 0;
  for (const photo of photos) {
    if (photo.path || !photo.uri) {
      uploaded.push(photo);
      continue;
    }
    const key = `${spaceId}:${photo.uri}`;
    try {
      const path =
        uploadedPaths.get(key) ??
        (await remote.uploadPhoto(photo.uri, spaceId));
      uploadedPaths.set(key, path);
      uploaded.push({ ...photo, path });
    } catch (e) {
      if (fromQueue && isNetworkError(e)) throw e;
      console.warn('[bucket] photo upload failed', e);
      if (fromQueue) {
        void reportError('alert', e, '사진 올리기');
        if (canRetryUpload(e)) throw new PhotoHeld(String(e));
        lost += 1;
      }
      uploaded.push(photo);
    }
  }
  if (lost > 0) {
    showToast(`사진 ${lost}장을 올리지 못했어요. 다시 넣어주세요`);
  }
  return uploaded;
}

/** 항목 사진과 기록 사진 중 아직 서버에 없는 것을 올린다. 바뀐 게 없으면 받은 항목 그대로 */
async function withUploadedItem(
  item: BucketItem,
  spaceId: string,
  fromQueue = false
): Promise<BucketItem> {
  const done = await withUploadedPhoto(item.done, spaceId, fromQueue);
  const photos = itemPhotos(item);
  const uploaded = await uploadPhotos(photos, spaceId, fromQueue);
  if (done === item.done && uploaded === photos) return item;
  return { ...item, done, photos: uploaded };
}

/** 사진들을 휴대폰과 (공간이면) 서버에서 지운다 */
function deletePhotos(photos: RecordPhoto[], spaceId: string | null) {
  for (const photo of photos) deletePhoto(photo.uri);
  if (spaceId) {
    useOutboxStore.getState().queuePhotoRemoval(photos.map((p) => p.path));
  }
}

/** 항목에 딸린 휴대폰 사진 파일을 모두 지운다 ('나만 보기' 항목) */
function deleteLocalPhotos(item: BucketItem) {
  deletePhotos([...recordPhotos(item.done), ...itemPhotos(item)], null);
}

/** 기록의 사진을 휴대폰과 (공간이면) 서버에서 지운다 */
function deleteRecordPhotos(done: DoneRecord | null, spaceId: string | null) {
  deletePhotos(recordPhotos(done), spaceId);
}

/** 새 사진 목록에서 빠진 예전 사진만 골라낸다 */
function removedPhotos(prev: RecordPhoto[], next: RecordPhoto[]) {
  const keptUris = new Set(next.map((p) => p.uri).filter(Boolean));
  const keptPaths = new Set(next.map((p) => p.path).filter(Boolean));
  return prev.filter(
    (p) => !(p.uri && keptUris.has(p.uri)) && !(p.path && keptPaths.has(p.path))
  );
}

/**
 * 할 것을 체크하면 잠깐 기다렸다가 한 번에 알린다 (연달아 체크해도 알림은 한 번).
 * 그 사이 체크를 풀면 서버가 '지금도 체크된 것'만 골라 알린다.
 */
const TODO_NOTIFY_DELAY_MS = 20 * 1000;
const todoNotify = new Map<
  string,
  {
    spaceId: string;
    todoIds: Set<string>;
    timer: ReturnType<typeof setTimeout>;
  }
>();
function scheduleTodoNotify(spaceId: string, itemId: string, todoId: string) {
  const key = `${spaceId}:${itemId}`;
  const prev = todoNotify.get(key);
  if (prev) clearTimeout(prev.timer);
  const todoIds = prev?.todoIds ?? new Set<string>();
  todoIds.add(todoId);
  const timer = setTimeout(() => {
    todoNotify.delete(key);
    notifySpace(spaceId, 'todo', [itemId], { todoIds: [...todoIds] });
  }, TODO_NOTIFY_DELAY_MS);
  todoNotify.set(key, { spaceId, todoIds, timer });
}

/** 맡을 사람을 정하면 잠깐 모았다가, 새로 맡은 사람에게 한 번에 알린다 (다시 뺐으면 서버가 거른다) */
const assignNotify = new Map<
  string,
  {
    assigned: Map<string, Set<string>>;
    timer: ReturnType<typeof setTimeout>;
  }
>();
function scheduleAssignNotify(
  spaceId: string,
  itemId: string,
  todoId: string,
  userIds: string[]
) {
  const key = `${spaceId}:${itemId}`;
  const prev = assignNotify.get(key);
  if (!prev && userIds.length === 0) return;
  if (prev) clearTimeout(prev.timer);
  const assigned = prev?.assigned ?? new Map<string, Set<string>>();
  assigned.set(todoId, new Set([...(assigned.get(todoId) ?? []), ...userIds]));
  const timer = setTimeout(() => {
    assignNotify.delete(key);
    for (const { todoIds, userIds: to } of groupByTodos(assigned)) {
      notifySpace(spaceId, 'assigned', [itemId], { todoIds, userIds: to });
    }
  }, TODO_NOTIFY_DELAY_MS);
  assignNotify.set(key, { assigned, timer });
}

/** 서버에서 받은 항목에 아직 안 올라간 내 할 것 변경을 다시 얹는다 */
function withPendingTodos(item: BucketItem, ops: TodoOp[] | undefined) {
  if (!ops || ops.length === 0) return item;
  return { ...item, todos: applyTodoOps(itemTodos(item), ops) };
}

/**
 * 서버에서 받은 목록과 폰의 목록을 합친다.
 * 아직 안 올라간 변경은 서버 목록보다 폰 내용을 믿는다 (대기열은 이 목록에서 내용을 읽어 올린다)
 */
function mergeServerRows(
  spaceId: string,
  local: BucketItem[],
  rows: remote.ItemRowWithReviews[]
): BucketItem[] {
  const { upserts, upsertFields, deletes, reviews, todoOps } =
    pendingFor(spaceId);
  const localById = new Map(local.map((it) => [it.id, it]));
  const merged = rows
    .filter((r) => !deletes.has(r.id))
    .map((r) => {
      const mine = localById.get(r.id);
      const fields = upsertFields.get(r.id);
      // 통째로 올릴 변경(새 항목)은 폰 것을 그대로, 칸만 바꾼 변경은 서버 것 위에 그 칸만 얹는다
      if (upserts.has(r.id) && mine && !fields) return mine;
      let next = withPendingTodos(remote.fromRow(r, mine), todoOps.get(r.id));
      if (fields && mine) next = remote.overlayFields(next, mine, fields);
      // 내 평가가 아직 안 올라갔으면 평가 목록은 폰 것을 쓴다
      return reviews.has(r.id) && mine
        ? { ...next, reviews: mine.reviews }
        : next;
    });
  const onServer = new Set(rows.map((r) => r.id));
  const notYetUp = local.filter(
    (it) => upserts.has(it.id) && !onServer.has(it.id)
  );
  return [...notYetUp, ...merged].sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
  );
}

/** 다른 공간들을 받는 중이면 같은 작업을 기다린다 */
let pullingOthers: Promise<void> | null = null;

/** 올리는 중이면 같은 작업을 기다린다 (두 번 올리지 않게) */
let flushing: Promise<boolean> | null = null;
let flushAgain = false;

export const useBucketStore = create<BucketState>()(
  persist(
    (set, get) => {
      const findItem = (id: string) => get().items.find((it) => it.id === id);
      const replaceItem = (id: string, next: BucketItem) =>
        set({ items: get().items.map((it) => (it.id === id ? next : it)) });

      /** 대기열에 넣은 변경을 바로 올려본다 (실패하면 대기열에 남는다) */
      const flushSoon = () => {
        void get().flushPending();
      };

      /**
       * 공간이면 항목들을 서버에 저장한다.
       * withTodos: 할 것 목록도 통째로 올린다 (새 항목, 수정 화면에서 할 것을 바꿨을 때만)
       */
      /** fields: 바뀐 칸들 (그 칸만 서버에서 고친다). 안 주면 통째로 올린다 (새로 담은 항목) */
      const pushItems = (
        items: BucketItem[],
        notify?: 'added' | 'done' | 'goal',
        withTodos = false,
        fields?: string[]
      ) => {
        const { spaceId } = get();
        if (!spaceId || items.length === 0) return;
        useOutboxStore.getState().queueUpsert(
          spaceId,
          items.map((it) => it.id),
          notify,
          withTodos,
          fields
        );
        flushSoon();
      };

      /** 할 것 변경을 폰에 바로 반영하고, 공간이면 이 변경만 서버에 보낸다 */
      const changeTodos = (
        itemId: string,
        ops: TodoOp[],
        spaceId = get().spaceId
      ) => {
        const prev = spaceId ? findIn(spaceId, itemId) : findItem(itemId);
        if (!prev) return;
        const next = { ...prev, todos: applyTodoOps(itemTodos(prev), ops) };
        if (!spaceId) {
          replaceItem(itemId, next);
          return;
        }
        patchIn(spaceId, next);
        useOutboxStore.getState().queueTodoOps(spaceId, itemId, ops);
        flushSoon();
      };

      /** 어느 공간(지금 보는 곳이면 items, 아니면 캐시)의 항목을 찾는다 */
      const findIn = (spaceId: string, id: string) => {
        const list =
          get().spaceId === spaceId
            ? get().items
            : (get().cache[spaceId] ?? []);
        return list.find((it) => it.id === id);
      };

      /** 사진 경로가 생긴 항목을 그 공간 목록에 반영한다 */
      const patchIn = (spaceId: string, next: BucketItem) => {
        const swap = (list: BucketItem[]) =>
          list.map((it) => (it.id === next.id ? next : it));
        if (get().spaceId === spaceId) {
          set({ items: swap(get().items) });
        } else {
          const cache = get().cache;
          set({ cache: { ...cache, [spaceId]: swap(cache[spaceId] ?? []) } });
        }
      };

      /** 한 공간의 대기 변경을 올린다. 네트워크 문제면 던진다 */
      const flushSpace = async (spaceId: string, entries: OutboxEntry[]) => {
        const outbox = useOutboxStore.getState();
        const deletes = entries.filter((e) => e.op === 'delete');
        const upserts = entries.filter((e) => e.op === 'upsert');
        const reviews = entries.filter((e) => e.op === 'review');
        const todoChanges = entries.filter((e) => e.op === 'todo');

        if (deletes.length > 0) {
          try {
            // 바로 지우지 않고 휴지통으로 (48시간 안에 되살릴 수 있다)
            await trashItems(deletes.map((e) => e.itemId));
          } catch (e) {
            // 인터넷·서버가 잠깐 안 된 거면 남겨 두고 다음에 다시 (버리면 말없이 사라진다)
            if (!isServerRejection(e)) throw e;
            // 서버가 거절한 변경은 계속 붙잡고 있지 않는다
            console.warn('[outbox] delete rejected', e);
          }
          outbox.settle(deletes);
        }

        const ready: { entry: OutboxEntry; item: BucketItem }[] = [];
        const missing: OutboxEntry[] = [];
        /** 사진을 못 올려 이번에는 미뤄 둔 항목 (할 것·평가도 같이 미룬다) */
        const held = new Set<string>();
        for (const entry of upserts) {
          const item = findIn(spaceId, entry.itemId);
          if (!item) {
            missing.push(entry);
            continue;
          }
          // 오프라인일 때 고른 사진을 지금 올린다. 인터넷 문제로 못 올리면 다음에 다시
          let uploaded: BucketItem;
          try {
            uploaded = await withUploadedItem(item, spaceId, true);
          } catch (e) {
            if (!(e instanceof PhotoHeld)) throw e;
            held.add(entry.itemId);
            continue;
          }
          let next = uploaded;
          if (uploaded !== item) {
            // 올리는 사이 이 항목을 또 고쳤으면 그 수정을 살리고 사진 경로만 붙인다
            next = mergeUploadedItem(
              findIn(spaceId, entry.itemId) ?? item,
              item,
              uploaded
            );
            patchIn(spaceId, next);
          }
          ready.push({ entry, item: next });
        }
        // 지금 폰에 없는 항목(공간 캐시가 지워짐 등)은 올릴 수 없다
        outbox.settle(missing);

        if (ready.length > 0) {
          let accepted = true;
          try {
            const withTodos = new Set(
              ready.filter((r) => r.entry.withTodos).map((r) => r.item.id)
            );
            // 새로 담은 항목은 통째로, 이미 서버에 있는 항목은 바뀐 칸만
            const whole = ready.filter((r) => !r.entry.fields);
            if (whole.length > 0) {
              await remote.upsertItems(
                whole.map((r) => r.item),
                spaceId,
                (id) => withTodos.has(id)
              );
            }
            for (const r of ready) {
              if (!r.entry.fields) continue;
              await remote.updateItemFields(
                r.item,
                spaceId,
                r.entry.fields,
                Boolean(r.entry.withTodos)
              );
            }
          } catch (e) {
            if (!isServerRejection(e)) throw e;
            console.warn('[outbox] upsert rejected', e);
            accepted = false;
          }
          outbox.settle(ready.map((r) => r.entry));
          if (accepted) {
            const ids = ready
              .filter((r) => r.entry.notify === 'added')
              .map((r) => r.item.id);
            if (ids.length > 0) notifySpace(spaceId, 'added', ids);
            // 날짜를 정했으면 상대도 바로 알게 (몇 월 며칠인지는 서버가 항목에서 읽는다)
            // 하루에 묶은 것은 하나하나 말고 날짜별로 한 번에 알린다
            const byDate = new Map<string, string[]>();
            for (const { entry, item } of ready) {
              if (entry.notify !== 'goal' || !item.goal) continue;
              const day = `${item.goal.date}~${item.goal.until ?? ''}`;
              byDate.set(day, [...(byDate.get(day) ?? []), item.id]);
            }
            for (const sameDay of byDate.values()) {
              notifySpace(spaceId, 'goal', sameDay);
            }
          }
        }

        // 할 것 체크·추가 (항목이 먼저 서버에 있어야 해서 저장 다음에).
        // 같은 변경을 다시 보내도 결과가 같아서, 올리는 사이에 더 바뀌면 다음에 통째로 다시 보낸다
        for (const entry of todoChanges) {
          if (held.has(entry.itemId)) continue;
          try {
            await remote.applyTodoOps(entry.itemId, entry.todoOps ?? []);
          } catch (e) {
            if (!isServerRejection(e)) throw e;
            console.warn('[outbox] todo rejected', e);
          }
          outbox.settle([entry]);
        }

        // 내 평가 (항목이 먼저 서버에 있어야 해서 맨 뒤에)
        const userId = useSpaceStore.getState().userId;
        if (!userId) return;
        for (const entry of reviews) {
          if (held.has(entry.itemId)) continue;
          const item = findIn(spaceId, entry.itemId);
          if (!item) {
            outbox.settle([entry]);
            continue;
          }
          let mine = myReview(item, userId);
          try {
            // 오프라인일 때 고른 내 사진을 지금 올린다. 인터넷 문제로 못 올리면 다음에 다시
            if (mine) {
              const photos = reviewPhotos(mine);
              const uploaded = await uploadPhotos(photos, spaceId, true);
              if (uploaded !== photos) {
                const before = mine;
                mine = { ...mine, photos: uploaded };
                // 사진을 올리는 사이 소감·별점을 고쳤을 수 있다. 지금 평가에 사진 경로만 붙인다
                // (사진까지 바꿨으면 폰 것은 그대로 두고, 그 변경을 올릴 때 다시 맞춘다)
                const latest = findIn(spaceId, item.id);
                const latestMine = latest ? myReview(latest, userId) : null;
                if (
                  latest &&
                  latestMine &&
                  latestMine.photos === before.photos
                ) {
                  const merged = { ...latestMine, photos: uploaded };
                  mine = merged;
                  patchIn(spaceId, {
                    ...latest,
                    reviews: (latest.reviews ?? []).map((r) =>
                      r.userId === userId ? merged : r
                    ),
                  });
                }
              }
            }
            if (mine) {
              await remote.upsertReview(item.id, spaceId, userId, mine);
            } else {
              await remote.deleteReview(item.id, userId);
            }
          } catch (e) {
            // 사진을 못 올렸으면 이 평가만 대기열에 남긴다
            if (e instanceof PhotoHeld) continue;
            if (!isServerRejection(e)) throw e;
            console.warn('[outbox] review rejected', e);
            outbox.settle([entry]);
            continue;
          }
          outbox.settle([entry]);
          // 별점을 남겼을 때만 알린다 (건너뛰기는 조용히)
          if (
            (entry.notify === 'done' || entry.notify === 'reviewed') &&
            mine?.rating
          ) {
            notifySpace(spaceId, entry.notify, [item.id]);
          } else if (mine && entry.newPhotos) {
            // 평가 알림이 안 갔는데 사진을 더 올렸으면 사진 알림 (그 사이 지운 건 빼고 센다)
            const count = Math.min(entry.newPhotos, reviewPhotos(mine).length);
            if (count > 0)
              notifySpace(spaceId, 'photos', [item.id], { photoCount: count });
          }
        }
      };

      /** 공간 항목의 내 평가를 바꾸고(null이면 지우기) 서버와 맞추라고 적어둔다 */
      const setMine = (
        id: string,
        review: Pick<ItemReview, 'rating' | 'review' | 'photos'> | null,
        notify?: 'done' | 'reviewed'
      ) => {
        const { spaceId } = get();
        const userId = useSpaceStore.getState().userId;
        if (!spaceId || !userId) return;
        const target = findItem(id);
        if (!target) return;
        const prevMine = myReview(target, userId);
        const others = (target.reviews ?? []).filter(
          (r) => r.userId !== userId
        );
        // 사진을 따로 안 넘기면 내 사진은 그대로 둔다
        const photos = review ? (review.photos ?? reviewPhotos(prevMine)) : [];
        // 빠진 내 사진은 휴대폰·서버에서 지운다
        deletePhotos(removedPhotos(reviewPhotos(prevMine), photos), spaceId);
        // 새로 고른 사진 수 (사진 알림용)
        const added = removedPhotos(photos, reviewPhotos(prevMine)).length;
        const reviews = review
          ? [
              ...others,
              {
                userId,
                rating: review.rating,
                review: review.review,
                updatedAt: new Date().toISOString(),
                // 처음 남긴 시각 (사진 순서·대표 사진이 고쳐도 안 바뀌게)
                createdAt: prevMine?.createdAt ?? new Date().toISOString(),
                photos,
              },
            ]
          : others;
        replaceItem(id, { ...target, reviews });
        useOutboxStore.getState().queueReview(spaceId, id, notify, added);
        flushSoon();
      };

      const runFlush = async () => {
        const outbox = useOutboxStore.getState();
        const bySpace = new Map<string, OutboxEntry[]>();
        for (const e of Object.values(outbox.entries)) {
          bySpace.set(e.spaceId, [...(bySpace.get(e.spaceId) ?? []), e]);
        }
        try {
          for (const [spaceId, entries] of bySpace) {
            await flushSpace(spaceId, entries);
          }
          const paths = useOutboxStore.getState().photoPaths;
          for (const path of paths) {
            try {
              await remote.removePhoto(path);
            } catch (e) {
              if (isNetworkError(e)) throw e;
              // 이미 없거나 지울 권한이 없는 사진은 붙잡고 있지 않는다
            }
            useOutboxStore.getState().settlePhotos([path]);
          }
        } catch (e) {
          noteFailure(e);
          return false;
        }
        if (bySpace.size > 0) useConnectionStore.getState().markOnline();
        // 인터넷 문제 없이 끝났다
        return true;
      };

      return {
        spaceId: null,
        items: [],
        cache: {},
        localTrash: [],
        sync: { status: 'idle', error: null },
        othersSync: { status: 'idle', failed: [] },

        addItem: (input) => get().addItems([input])[0],

        addItems: (inputs) => {
          // 같은 시각으로 만들면 순서가 섞일 수 있어서 1ms씩 차이를 둔다 (먼저 고른 게 위로)
          const now = dayjs();
          const created: BucketItem[] = inputs.map((input, i) => ({
            ...input,
            id: remote.newItemId(),
            createdAt: now.subtract(i, 'millisecond').toISOString(),
            done: null,
          }));
          set({ items: [...created, ...get().items] });
          // 저장되면 같은 공간 사람들에게 알린다
          pushItems(created, 'added', true);
          if (created.length > 0) celebrateChristmas();
          return created.map((it) => it.id);
        },

        addDone: async (input, record, photos) => {
          const item: BucketItem = {
            ...input,
            id: remote.newItemId(),
            createdAt: dayjs().toISOString(),
            done: null,
          };
          set({ items: [item, ...get().items] });
          pushItems([item], undefined, true);
          if (get().spaceId) await get().recordDone(item.id, record, photos);
          else
            await get().recordDone(item.id, withRecordPhotos(record, photos));
          return item.id;
        },

        planDay: (ids, date) => {
          const moved: BucketItem[] = [];
          const same: BucketItem[] = [];
          ids.forEach((id, order) => {
            const prev = findItem(id);
            if (!prev) return;
            const remind = prev.goal?.remind ?? DEFAULT_GOAL_REMIND;
            const next: BucketItem = {
              ...prev,
              goal: { date, until: null, remind, order },
            };
            replaceItem(id, next);
            (prev.goal?.date === date ? same : moved).push(next);
          });
          // 이미 그날로 잡혀 있던 것은 순서만 바뀌어서 알리지 않는다
          pushItems(same, undefined, false, ['goal']);
          pushItems(moved, 'goal', false, ['goal']);
        },

        planNextYear: (id, anniversary, remind) => {
          const prev = findItem(id);
          if (!prev) return;
          const { date } = anniversary;
          const next: BucketItem = {
            ...prev,
            anniversary,
            goal: { date, remind, until: null },
            repeat: { every: 'year', restUntil: restUntilFor(date) },
          };
          replaceItem(id, next);
          // 한 해 뒤의 일이라 상대에게 '날짜를 정했어요'를 보내지 않는다
          pushItems([next], undefined, false, [
            'anniversary',
            'goal',
            'repeat',
          ]);
        },

        updateItem: (id, input) => {
          const prev = findItem(id);
          if (!prev) return;
          const next = { ...prev, ...input };
          // 빠진 항목 사진은 휴대폰·서버에서 지운다
          if (input.photos) {
            deletePhotos(
              removedPhotos(itemPhotos(prev), itemPhotos(next)),
              get().spaceId
            );
          }
          replaceItem(id, next);
          // 할 것은 정말 바뀌었을 때만 통째로 올린다 (안 바꿨는데 덮어쓰면 상대 체크가 사라진다)
          const todosChanged =
            'todos' in input &&
            JSON.stringify(itemTodos(prev)) !== JSON.stringify(itemTodos(next));
          // 정말 바뀐 칸만 올린다 (할 것은 todosChanged로 따로).
          // 수정 화면은 모든 칸을 넘기지만, 안 바꾼 칸까지 올리면 그 사이 상대가 고친 것을 되돌린다
          const before = prev as unknown as Record<string, unknown>;
          const after = next as unknown as Record<string, unknown>;
          const changed = Object.keys(input).filter(
            (key) =>
              key !== 'todos' &&
              JSON.stringify(before[key]) !== JSON.stringify(after[key])
          );
          // 날짜를 새로 정했거나 옮겼을 때만 알린다 (알림 시점만 바꾼 것은 조용히)
          const goalMoved =
            !!next.goal &&
            (next.goal.date !== prev.goal?.date ||
              (next.goal.until ?? null) !== (prev.goal?.until ?? null));
          pushItems(
            [next],
            goalMoved ? 'goal' : undefined,
            todosChanged,
            changed
          );
        },

        followAnniversary: (moves) => {
          const changed: BucketItem[] = [];
          for (const { id, goal, anniversary, repeat } of moves) {
            const prev = findItem(id);
            if (!prev) continue;
            const next = {
              ...prev,
              goal,
              anniversary,
              repeat: repeat ?? prev.repeat,
            };
            replaceItem(id, next);
            changed.push(next);
          }
          pushItems(changed, undefined, false, [
            'goal',
            'anniversary',
            'repeat',
          ]);
        },

        checkTodo: (itemId, todoId, done, inSpace) => {
          const spaceId = inSpace ?? get().spaceId;
          changeTodos(itemId, [{ type: 'check', todoId, done }], spaceId);
          // 체크했을 때만 같은 공간 사람들에게 알린다 (잠깐 모았다가)
          if (done && spaceId) scheduleTodoNotify(spaceId, itemId, todoId);
        },

        assignTodo: (itemId, todoId, userIds) => {
          const { spaceId } = get();
          const todo = itemTodos(findItem(itemId)).find((t) => t.id === todoId);
          if (!spaceId || !todo) return;
          const before = todo.assignees ?? [];
          changeTodos(itemId, [{ type: 'assign', todoId, assignees: userIds }]);
          const me = useSpaceStore.getState().userId;
          scheduleAssignNotify(
            spaceId,
            itemId,
            todoId,
            userIds.filter((id) => id !== me && !before.includes(id))
          );
        },

        addTodo: (itemId, text) =>
          changeTodos(itemId, [
            { type: 'add', todo: { id: newTodoId(), text, done: false } },
          ]),

        removeItems: (ids) => {
          const idSet = new Set(ids);
          const targets = get().items.filter((it) => idSet.has(it.id));
          const { spaceId } = get();
          if (!spaceId) {
            // 나만 보기: 사진까지 그대로 폰 휴지통에 48시간 둔다
            const deletedAt = new Date().toISOString();
            set({
              items: get().items.filter((it) => !idSet.has(it.id)),
              localTrash: [
                ...targets.map((item) => ({ item, deletedAt })),
                ...get().localTrash,
              ],
            });
            get().purgeLocalTrash();
            return;
          }
          for (const t of targets) {
            const photos = [
              ...recordPhotos(t.done),
              ...itemPhotos(t),
              // 사람마다 올린 기록 사진도 (항목이 지워지면 평가도 같이 지워진다)
              ...(t.reviews ?? []).flatMap(reviewPhotos),
            ];
            // 공간: 휴지통에 48시간 남으니 서버 사진은 그대로 둔다 (정리는 휴지통이 한다).
            // 휴대폰 사본은 서버에 올라간 것만 지운다 (되살리면 서버에서 다시 받는다)
            for (const p of photos) if (p.path) deletePhoto(p.uri);
          }
          set({ items: get().items.filter((it) => !idSet.has(it.id)) });

          useOutboxStore.getState().queueDelete(spaceId, ids);
          flushSoon();
        },

        restoreLocal: (id) => {
          get().purgeLocalTrash();
          const { spaceId, items, cache, localTrash } = get();
          const found = localTrash.find((t) => t.item.id === id);
          if (!found) return false;
          // 원래 있던 자리로 (담은 순서)
          const put = (list: BucketItem[]) =>
            [...list, found.item].sort(
              (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
            );
          set({
            localTrash: localTrash.filter((t) => t !== found),
            ...(spaceId === null
              ? { items: put(items) }
              : {
                  cache: { ...cache, [LOCAL_KEY]: put(cache[LOCAL_KEY] ?? []) },
                }),
          });
          return true;
        },

        removeLocalForever: (ids) => {
          const gone = new Set(ids);
          const { localTrash } = get();
          for (const t of localTrash) {
            if (gone.has(t.item.id)) deleteLocalPhotos(t.item);
          }
          set({ localTrash: localTrash.filter((t) => !gone.has(t.item.id)) });
        },

        purgeLocalTrash: () => {
          const { kept, expired } = splitTrash(get().localTrash, Date.now());
          if (expired.length === 0) return;
          for (const t of expired) deleteLocalPhotos(t.item);
          set({ localTrash: kept });
        },

        recordDone: async (id, record, myPhotos) => {
          const target = findItem(id);
          if (!target) return null;
          const prev = target.done;
          const { spaceId } = get();
          let renewed: string | null = null;

          // 공간이면 새로 고른 사진(서버 경로가 아직 없음)을 먼저 올려본다.
          // 오프라인이라 못 올린 사진은 폰 파일로 남겨두고, 다시 연결되면 대기열이 올린다
          // 기록 화면이 정한 시작일을 쓴다. 안 정했으면 예전 기록·시작하기의 시작일을 그대로 옮긴다.
          // 시작일보다 앞선 날로 기록하면 기간이 맞지 않아 뺀다
          const startDate =
            'startDate' in record
              ? record.startDate
              : (prev?.startDate ?? target.started?.date ?? null);
          const dated: DoneRecord = {
            ...record,
            startDate: startDate && startDate <= record.date ? startDate : null,
          };
          const next: DoneRecord =
            spaceId && useConnectionStore.getState().online
              ? ((await withUploadedPhoto(dated, spaceId)) ?? dated)
              : dated;

          // 빠진 예전 사진 정리. 사람별 사진(평가)에 있는 것은 지우지 않는다
          // (예전 앱이 옮긴 사진을 기록에 다시 올려 둔 경우)
          const nextPhotos = [
            ...recordPhotos(next),
            ...(target.reviews ?? []).flatMap(reviewPhotos),
            ...(myPhotos ?? []),
          ];
          const keptUris = new Set(nextPhotos.map((p) => p.uri));
          const keptPaths = new Set(nextPhotos.map((p) => p.path));
          const removedPaths: string[] = [];
          for (const photo of recordPhotos(prev)) {
            if (photo.uri && !keptUris.has(photo.uri)) deletePhoto(photo.uri);
            if (photo.path && !keptPaths.has(photo.path)) {
              removedPaths.push(photo.path);
            }
          }
          if (spaceId) {
            useOutboxStore.getState().queuePhotoRemoval(removedPaths);
          }

          // 매년 하기를 처음 해냈으면 다음 해 것을 '쉬는 중'으로 새로 담는다
          // (이 항목은 일지에 남고 매년 하기 표시는 새 항목으로 넘어간다)
          if (!prev) celebrateChristmas();
          const renew = !prev && target.repeat ? target : null;
          const item = renew
            ? { ...target, done: next, repeat: null, started: null }
            : { ...target, done: next, started: null };
          replaceItem(id, item);
          pushItems([item], undefined, false, ['done', 'started', 'repeat']);
          if (renew) {
            // 기념일 연결은 이번 것(올해 생일)에만 남긴다
            const copy: BucketItem = {
              id: remote.newItemId(),
              kind: renew.kind,
              title: renew.title,
              category: renew.category,
              setting: renew.setting,
              location: renew.location,
              place: renew.place ?? null,
              memo: renew.memo,
              links: renew.links ?? [],
              // 할 것은 체크를 풀고, 맡은 사람은 다시 정하게
              todos: copiedTodos(renew),
              createdAt: new Date().toISOString(),
              done: null,
              repeat: {
                every: 'year',
                restUntil: nextRestUntil(
                  next.date,
                  dayjs().format('YYYY-MM-DD')
                ),
              },
            };
            set({ items: [copy, ...get().items] });
            pushItems([copy], undefined, true);
            renewed = copy.id;
          }
          if (spaceId) {
            // 별점·소감은 내 평가로. 처음 남긴 기록이면 'done', 남이 남긴 기록에 더하면 'reviewed' 알림
            const hadMine = Boolean(
              myReview(target, useSpaceStore.getState().userId)
            );
            setMine(
              id,
              {
                rating: record.rating,
                review: record.review,
                photos: myPhotos,
              },
              !prev ? 'done' : hadMine ? undefined : 'reviewed'
            );
          }
          return renewed;
        },

        saveMyReview: (id, review) => {
          const target = findItem(id);
          if (!target?.done) return;
          const hadMine = Boolean(
            myReview(target, useSpaceStore.getState().userId)
          );
          setMine(id, review, hadMine ? undefined : 'reviewed');
        },

        clearDone: (id) => get().clearDoneMany([id]),

        clearDoneMany: (ids) => {
          const idSet = new Set(ids);
          const cleared: BucketItem[] = [];
          const { spaceId } = get();
          const userId = useSpaceStore.getState().userId;
          const onlyMine: string[] = [];
          set({
            items: get().items.map((it) => {
              if (!idSet.has(it.id) || !it.done) return it;
              // 공간에서 다른 사람 평가가 남아 있으면 내 평가만 지운다 (기록은 그대로)
              const othersLeft = (it.reviews ?? []).some(
                (r) => r.userId !== userId
              );
              if (spaceId && othersLeft) {
                onlyMine.push(it.id);
                return it;
              }
              deleteRecordPhotos(it.done, spaceId);
              // 시작하고 해낸 기록을 지우면 다시 진행 중으로 돌아간다
              const next = {
                ...it,
                done: null,
                started: it.done.startDate ? { date: it.done.startDate } : null,
              };
              cleared.push(next);
              return next;
            }),
          });
          pushItems(cleared, undefined, false, ['done', 'started']);
          if (spaceId) {
            for (const id of [...onlyMine, ...cleared.map((it) => it.id)]) {
              setMine(id, null);
            }
          }
        },

        addItemsTo: async (target, inputs) => {
          if (target === get().spaceId) {
            get().addItems(inputs);
            return;
          }
          const now = dayjs();
          const created: BucketItem[] = inputs.map((input, i) => ({
            ...input,
            id: remote.newItemId(),
            createdAt: now.subtract(i, 'millisecond').toISOString(),
            done: null,
          }));
          if (target) {
            await remote.upsertItems(created, target);
            notifySpace(
              target,
              'added',
              created.map((it) => it.id)
            );
          }
          // 그 공간으로 바꾸면 바로 보이게 저장해 둔 목록에도 넣는다
          const key = cacheKey(target);
          const { cache } = get();
          set({
            cache: { ...cache, [key]: [...created, ...(cache[key] ?? [])] },
          });
        },

        showSpace: (spaceId) => {
          const { spaceId: current, items, cache } = get();
          if (current === spaceId) return;
          set({
            spaceId,
            items: cache[cacheKey(spaceId)] ?? [],
            cache: { ...cache, [cacheKey(current)]: items },
            sync: { status: 'idle', error: null },
          });
        },

        switchSpace: async (spaceId) => {
          get().showSpace(spaceId);
          if (spaceId) await get().pull();
        },

        resetAll: () => {
          const { items, cache, localTrash } = get();
          for (const it of [
            ...items,
            ...Object.values(cache).flat(),
            ...localTrash.map((t) => t.item),
          ]) {
            for (const photo of recordPhotos(it.done)) deletePhoto(photo.uri);
            for (const photo of itemPhotos(it)) deletePhoto(photo.uri);
          }
          set({ spaceId: null, items: [], cache: {}, localTrash: [] });
          useOutboxStore.getState().clear();
        },

        moveLocalTo: async (spaceId, onlyId) => {
          const { spaceId: current, items, cache } = get();
          const localItems = (
            current === null ? items : (cache[LOCAL_KEY] ?? [])
          ).filter((it) => !onlyId || it.id === onlyId);
          if (localItems.length === 0) return;

          const userId = useSpaceStore.getState().userId;
          const uploaded: BucketItem[] = [];
          // 기록 사진은 공간에서 내 사진(내 평가)이 된다
          const myPhotos = new Map<string, RecordPhoto[]>();
          for (const it of localItems) {
            const withPhotos = await withUploadedItem(it, spaceId);
            // 사진을 하나라도 못 올렸으면 여기서 멈춘다. 그냥 넘어가면 사진 없이 올라가고
            // 아래에서 '나만 보기'를 비워서 그 사진이 어디에도 남지 않는다
            const unsent = [
              ...itemPhotos(withPhotos),
              ...recordPhotos(withPhotos.done),
            ].some((p) => p.uri && !p.path);
            if (unsent) {
              throw new Error(
                '사진을 올리지 못했어요. 인터넷 연결을 확인하고 다시 시도해주세요.'
              );
            }
            const next = {
              ...withPhotos,
              id: remote.ensureUuid(it.id),
            };
            if (userId && next.done) {
              myPhotos.set(next.id, recordPhotos(next.done));
              next.done = withRecordPhotos(next.done, []);
            }
            uploaded.push(next);
          }
          await remote.upsertItems(uploaded, spaceId);
          // 해낸 기록의 별점·소감은 공간에서 내 평가가 된다
          if (userId) {
            for (const it of uploaded) {
              if (!it.done) continue;
              await remote.upsertReview(it.id, spaceId, userId, {
                rating: it.done.rating,
                review: it.done.review,
                photos: myPhotos.get(it.id) ?? [],
              });
            }
          }

          // 옮긴 것만 '나만 보기'에서 뺀다. 올리는 사이에 새로 담거나 고친 것은 남겨 두고,
          // 그 사이 다른 공간으로 바꿨어도 그 공간 목록은 건드리지 않는다
          const moved = new Set(localItems);
          const now = get();
          // 옮긴 공간의 목록에도 바로 넣어 둔다 (서버에서 다시 받기 전에도 보이고 고칠 수 있게)
          const ids = new Set(uploaded.map((it) => it.id));
          const withMoved = (list: BucketItem[]) => [
            ...uploaded,
            ...list.filter((it) => !ids.has(it.id)),
          ];
          const left = (list: BucketItem[]) =>
            list.filter((it) => !moved.has(it));
          const next = { ...now.cache };
          if (now.spaceId !== null) {
            next[LOCAL_KEY] = left(now.cache[LOCAL_KEY] ?? []);
          }
          if (now.spaceId !== spaceId) {
            next[spaceId] = withMoved(now.cache[spaceId] ?? []);
          }
          set({
            cache: next,
            items:
              now.spaceId === null
                ? left(now.items)
                : now.spaceId === spaceId
                  ? withMoved(now.items)
                  : now.items,
          });
        },

        pull: async () => {
          const { spaceId } = get();
          if (!spaceId) return;
          set({ sync: { status: 'loading', error: null } });
          // 오프라인 때 바꾼 내용을 먼저 올린다 (못 올려도 아래에서 지켜준다)
          await get().flushPending();
          let rows: remote.ItemRowWithReviews[];
          try {
            rows = await remote.fetchItems(spaceId);
          } catch (e) {
            noteFailure(e);
            if (get().spaceId === spaceId) {
              set({ sync: { status: 'error', error: e } });
            }
            throw e;
          }
          useConnectionStore.getState().markOnline();
          // 받는 사이에 다른 공간으로 바꿨으면 버린다
          if (get().spaceId !== spaceId) return;
          set({ sync: { status: 'idle', error: null } });

          set({ items: mergeServerRows(spaceId, get().items, rows) });
        },

        pullOthers: (spaceIds) => {
          if (pullingOthers) return pullingOthers;
          pullingOthers = (async () => {
            set({ othersSync: { status: 'loading', failed: [] } });
            // 못 올린 변경은 아래에서 합칠 때 지켜준다
            await get().flushPending();
            const failed: string[] = [];
            await Promise.all(
              spaceIds.map(async (id) => {
                // 지금 보는 공간은 pull과 실시간이 맡는다
                if (get().spaceId === id) return;
                try {
                  const rows = await remote.fetchItems(id);
                  // 받는 사이에 그 공간을 열었으면 버린다 (그쪽에서 따로 받는다)
                  if (get().spaceId === id) return;
                  const { cache } = get();
                  set({
                    cache: {
                      ...cache,
                      [id]: mergeServerRows(id, cache[id] ?? [], rows),
                    },
                  });
                } catch (e) {
                  noteFailure(e);
                  failed.push(id);
                }
              })
            );
            set({ othersSync: { status: 'idle', failed } });
          })().finally(() => {
            pullingOthers = null;
          });
          return pullingOthers;
        },

        flushPending: () => {
          if (flushing) {
            // 올리는 사이에 새로 바뀐 게 있으면 끝나고 한 번 더 올린다
            flushAgain = true;
            return flushing;
          }
          flushing = (async () => {
            let ok = await runFlush();
            while (ok && flushAgain) {
              flushAgain = false;
              ok = await runFlush();
            }
            flushAgain = false;
            const left = useOutboxStore.getState();
            return (
              ok &&
              Object.keys(left.entries).length === 0 &&
              left.photoPaths.length === 0
            );
          })().finally(() => {
            flushing = null;
          });
          return flushing;
        },

        applyRemoteRow: (row) => {
          if (row.space_id !== get().spaceId) return;
          // 폰에서 바꾸고 아직 안 올라간 항목은 폰 내용을 유지한다
          const pending = pendingFor(row.space_id);
          const fields = pending.upsertFields.get(row.id);
          if (pending.upserts.has(row.id) && !fields) return;
          const items = get().items;
          const local = items.find((it) => it.id === row.id);
          let received = remote.fromRow(row, local);
          const missing = remote.missingFields(row);
          if (missing.length > 0) {
            // 빠진 칸은 폰 것을 둔다. 폰에 없던 항목이면 채울 수 없으니 목록을 새로 받는다
            if (!local) {
              void get()
                .pull()
                .catch(() => {});
              return;
            }
            received = remote.overlayFields(received, local, missing);
          }
          // 아직 안 올라간 내 체크는 받은 목록 위에 다시 얹는다
          let next = withPendingTodos(received, pending.todoOps.get(row.id));
          // 내가 바꾸고 아직 안 올라간 칸은 폰 것을 유지하고, 나머지는 받은 것으로
          if (fields && local) next = remote.overlayFields(next, local, fields);
          set({
            items: local
              ? items.map((it) => (it.id === row.id ? next : it))
              : [next, ...items],
          });
        },

        applyRemoteDelete: (id) => {
          set({ items: get().items.filter((it) => it.id !== id) });
        },

        bumpCommentCount: (itemId, delta) => {
          const target = findItem(itemId);
          if (!target) return;
          replaceItem(itemId, {
            ...target,
            commentCount: Math.max(0, (target.commentCount ?? 0) + delta),
          });
        },

        applyRemoteReview: (row) => {
          const { spaceId } = get();
          if (row.space_id !== spaceId) return;
          // 내가 바꾸고 아직 안 올라간 평가는 폰 것을 유지한다
          const me = useSpaceStore.getState().userId;
          if (
            row.user_id === me &&
            pendingFor(spaceId).reviews.has(row.item_id)
          ) {
            return;
          }
          const target = findItem(row.item_id);
          if (!target) return;
          const before = myReview(target, row.user_id);
          const review = remote.reviewFromRow(row, before);
          // 큰 칸이 안 바뀌었으면 빠져서 온다 (applyRemoteRow와 같다). 폰 것을 그대로 둔다
          if (before && row.review === undefined) review.review = before.review;
          if (before && row.photos === undefined) review.photos = before.photos;
          replaceItem(row.item_id, {
            ...target,
            reviews: [
              ...(target.reviews ?? []).filter((r) => r.userId !== row.user_id),
              review,
            ],
          });
        },

        applyRemoteReviewDelete: (old) => {
          const { spaceId } = get();
          if (!old.item_id || !old.user_id || !spaceId) return;
          const me = useSpaceStore.getState().userId;
          if (
            old.user_id === me &&
            pendingFor(spaceId).reviews.has(old.item_id)
          ) {
            return;
          }
          const target = findItem(old.item_id);
          if (!target) return;
          replaceItem(old.item_id, {
            ...target,
            reviews: (target.reviews ?? []).filter(
              (r) => r.userId !== old.user_id
            ),
          });
        },
      };
    },
    {
      // 이름은 처음 저장한 키를 그대로 써야 기존 데이터를 읽는다
      name: 'doit2-places',
      version: 4,
      storage: createJSONStorage(() => AsyncStorage),
      // 지금 공간의 항목은 그 공간 캐시에 넣어서 저장한다
      partialize: (state): Persisted => ({
        spaceId: state.spaceId,
        cache: { ...state.cache, [cacheKey(state.spaceId)]: state.items },
        localTrash: state.localTrash,
      }),
      // 앱을 켤 때 시간이 지난 '나만 보기' 휴지통을 치운다
      onRehydrateStorage: () => (state) => state?.purgeLocalTrash(),
      merge: (persisted, current) => {
        const p = persisted as Persisted | undefined;
        if (!p) return current;
        return {
          ...current,
          spaceId: p.spaceId,
          cache: p.cache,
          items: p.cache[cacheKey(p.spaceId)] ?? [],
          localTrash: p.localTrash ?? [],
        };
      },
      migrate: (persisted, version): Persisted => {
        let items: V2Item[];
        if (version < 2) {
          // v1 → v2: 장소만 있던 데이터를 '가보기'로, visit → done
          const old = (persisted as { places?: V1Place[] }).places ?? [];
          items = old.map(({ visit, ...rest }) => ({
            ...rest,
            kind: 'place',
            done: visit,
          }));
        } else if (version < 4) {
          items = (persisted as { items?: V2Item[] }).items ?? [];
        } else {
          return persisted as Persisted;
        }
        // v2 → v3: 실내/실외는 카테고리 기본값으로
        // v3 → v4: 공간별 캐시. 예전 커플 서버는 없어졌으므로 전부 '나만 보기'로 돌린다
        const local = items.map((it): BucketItem => ({
          ...it,
          setting:
            (it as BucketItem).setting ??
            DEFAULT_SETTING[it.category] ??
            'indoor',
          done: it.done
            ? { ...it.done, photoPath: null, photos: undefined }
            : null,
        }));
        return { spaceId: null, cache: { [LOCAL_KEY]: local } };
      },
    }
  )
);

export function useBucketItem(id: string | undefined) {
  return useBucketStore((state) => state.items.find((it) => it.id === id));
}

/** 저장된 데이터를 다 불러왔는지 */
export function useBucketStoreHydrated() {
  return useSyncExternalStore(
    (onChange) => useBucketStore.persist.onFinishHydration(onChange),
    () => useBucketStore.persist.hasHydrated()
  );
}
