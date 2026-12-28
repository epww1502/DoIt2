import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Sparkles, Wand2 } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  Chip,
  Icon,
  NavBar,
  Segmented,
  Text,
  TextField,
} from '@/components/atoms';
import { TextArea } from '@/components/atoms/TextArea';
import { BottomBar } from '@/components/bucket/BottomBar';
import { FieldLabel } from '@/components/bucket/FieldLabel';
import { OtherWays } from '@/components/bucket/OtherWays';
import { GoalField } from '@/components/bucket/GoalField';
import { RepeatField } from '@/components/bucket/RepeatField';
import { ItemPhotosField } from '@/components/bucket/ItemPhotosField';
import { LinksField } from '@/components/bucket/LinksField';
import { MAX_TODOS, TodoListField } from '@/components/bucket/TodoListField';
import { PlaceField } from '@/components/bucket/PlaceField';
import { PERSONAL } from '@/components/space/SpaceSwitcher';
import { useShowLocal } from '@/hooks/useShowLocal';
import { enterSpaceOf, useAllSpacesOn } from '@/hooks/useAllSpaces';
import { useKeyboardAwareForm } from '@/hooks/useKeyboardHeight';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { findDuplicate } from '@/lib/bucket/duplicate';
import {
  deletePhoto,
  saveSharedPhoto,
  showPhotoLoadError,
} from '@/lib/bucket/photo';
import {
  CATEGORIES_BY_KIND,
  DEFAULT_SETTING,
  itemPhotos,
  itemTodos,
  KIND_META,
  newTodoId,
  MAX_ITEM_PHOTOS,
  MAX_LINKS,
  SETTING_META,
  type BucketKind,
  type BucketSetting,
  type CategoryKey,
  type GoalInfo,
  type RepeatInfo,
  type PlaceInfo,
  type ItemLink,
  type ItemTodo,
  type RecordPhoto,
} from '@/lib/bucket/types';
import { KIND_ICON } from '@/components/bucket/kindIcons';
import type { SegmentedOption } from '@/components/atoms/Segmented';
import { useBucketItem, useBucketStore } from '@/store/useBucketStore';
import { useSpaceStore } from '@/store/useSpaceStore';
import { usePlacePickStore } from '@/store/usePlacePickStore';
import { ensureReminderPermission } from '@/lib/reminders';
import { fillFromTitle } from '@/lib/ai';
import { ensureAiConsent } from '@/lib/aiConsent';
import { pickAiPlace, type AiFill } from '@/lib/bucket/aiDraft';
import { fillLocally } from '@/lib/bucket/localDraft';
import { showAlert } from '@/lib/dialog';
import { hapticSuccess } from '@/lib/haptics';
import { showToast } from '@/lib/toast';
import { cn } from '@/lib/utils';
import { errorMessage } from '@/lib/errors';
import { searchKakaoPlaces } from '@/lib/kakao';
import { fetchLinkPreview } from '@/lib/linkPreview';
import {
  MAP_APP_LABEL,
  nameFromPage,
  parseMapShare,
  pickSharedPlace,
} from '@/lib/bucket/mapShare';

const KIND_OPTIONS: SegmentedOption<BucketKind>[] = [
  {
    value: 'place',
    label: KIND_META.place.label,
    icon: KIND_ICON.place,
  },
  {
    value: 'activity',
    label: KIND_META.activity.label,
    icon: KIND_ICON.activity,
  },
];

const SETTING_OPTIONS: { value: BucketSetting; label: string }[] = [
  {
    value: 'indoor',
    label: SETTING_META.indoor.label,
  },
  {
    value: 'outdoor',
    label: SETTING_META.outdoor.label,
  },
];

/** 공유로 넘어온 사진 경로들 (주소에 JSON 배열로 실려 온다). 이상하면 빈 목록 */
function sharedPhotoPaths(param: string): string[] {
  try {
    const parsed: unknown = JSON.parse(param);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((p): p is string => typeof p === 'string' && p.length > 0)
      .slice(0, MAX_ITEM_PHOTOS);
  } catch {
    return [];
  }
}

/** 버킷리스트 담기. ?id= 가 있으면 수정 */
export default function BucketFormScreen() {
  // shared…: 다른 앱에서 '공유 → DoIt2'로 넘어온 것 (components/sync/ShareInSync.tsx)
  const {
    id,
    sharedMap,
    sharedTitle,
    sharedUrl,
    sharedLinkTitle,
    sharedPhotos,
  } = useLocalSearchParams<{
    id?: string;
    sharedMap?: string;
    sharedTitle?: string;
    sharedUrl?: string;
    sharedLinkTitle?: string;
    /** 공유받은 사진 파일 경로들 (JSON 배열) */
    sharedPhotos?: string;
  }>();
  const { keyboardHeight, scrollRef, onScroll, ensureFocusedVisible } =
    useKeyboardAwareForm();
  const editing = useBucketItem(id);
  // 전체 보기에서는 지금 공간이 화면에 안 보이니, 어디에 담기는지 보여주고 바꿀 수 있게 한다
  const showTarget = useAllSpacesOn() && !id;
  const targetId = useBucketStore((state) => state.spaceId);
  const showLocal = useShowLocal();
  const spaces = useSpaceStore((state) => state.spaces);
  const addItem = useBucketStore((state) => state.addItem);
  const updateItem = useBucketStore((state) => state.updateItem);

  const [kind, setKind] = useState<BucketKind>(editing?.kind ?? 'place');
  const [title, setTitle] = useState(
    editing?.title ?? (sharedTitle ?? '').slice(0, 40)
  );
  const [category, setCategory] = useState<CategoryKey>(
    editing?.category ?? CATEGORIES_BY_KIND.place[0].key
  );
  const [setting, setSetting] = useState<BucketSetting>(
    editing?.setting ?? DEFAULT_SETTING[CATEGORIES_BY_KIND.place[0].key]
  );
  const [location, setLocation] = useState(editing?.location ?? '');
  const [place, setPlace] = useState<PlaceInfo | null>(editing?.place ?? null);
  const [memo, setMemo] = useState(editing?.memo ?? '');
  const [links, setLinks] = useState<ItemLink[]>(
    editing?.links ??
      (sharedUrl ? [{ url: sharedUrl, title: sharedLinkTitle ?? null }] : [])
  );
  // 목표 날짜 (선택). 스위치를 켜야 보인다
  const [goal, setGoal] = useState<GoalInfo | null>(editing?.goal ?? null);
  const [repeat, setRepeat] = useState<RepeatInfo | null>(
    editing?.repeat ?? null
  );
  // 사진 (최대 3장, 첫 번째가 대표). uri: 이 휴대폰 파일, path: 서버에 올라간 사진
  const [todos, setTodos] = useState<ItemTodo[]>(() => itemTodos(editing));
  const [photos, setPhotos] = useState<RecordPhoto[]>(() =>
    itemPhotos(editing)
  );

  /** 이번 화면에서 새로 고른 사진이면 파일을 지운다 (저장된 사진은 저장할 때 정리) */
  const savedUris = new Set(itemPhotos(editing).map((p) => p.uri));
  const discardNewPhoto = (photo: RecordPhoto) => {
    if (photo.uri && !savedUris.has(photo.uri)) deletePhoto(photo.uri);
  };

  // 처음과 달라진 게 있으면 나가기 전에 묻는다 (빈 할 것 줄은 안 쓴 것으로 본다)
  const form = JSON.stringify([
    kind,
    title.trim(),
    category,
    setting,
    location.trim(),
    place,
    memo.trim(),
    links,
    goal,
    repeat,
    photos,
    todos.filter((t) => t.text.trim() !== ''),
  ]);
  const [initialForm] = useState(form);
  const leave = useLeaveGuard({
    dirty: form !== initialForm,
    onDiscard: () => {
      for (const photo of photos) discardNewPhoto(photo);
    },
  });

  // 장소 검색 화면에서 고르고 돌아오면 받아서 채운다
  const takePicked = usePlacePickStore((state) => state.take);
  // 할 것 줄의 핀으로 검색하러 갔으면 그 할 것 id (돌아오면 그 줄에 장소를 붙인다)
  const pickingTodo = useRef<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      const picked = takePicked();
      const todoId = pickingTodo.current;
      pickingTodo.current = null;
      if (!picked) return;
      if (todoId) {
        setTodos((prev) =>
          prev.map((t) => (t.id === todoId ? { ...t, place: picked } : t))
        );
        return;
      }
      setPlace(picked);
      setLocation(picked.address);
      // 이름을 아직 안 적었으면 가게 이름으로 채운다
      setTitle((prev) => (prev.trim() ? prev : picked.name.slice(0, 40)));
    }, [takePicked])
  );

  const openSearch = () =>
    router.push({
      pathname: '/item/search-place',
      params: { q: place?.name ?? (title.trim() || location.trim()) },
    });

  const openTodoSearch = (todo: ItemTodo) => {
    pickingTodo.current = todo.id;
    router.push({
      pathname: '/item/search-place',
      params: { q: todo.place?.name ?? todo.text.trim() },
    });
  };

  // 지도 앱 공유 글에서 장소를 찾는 중
  const [findingPlace, setFindingPlace] = useState(false);

  /**
   * 네이버지도·카카오맵에서 '공유'로 복사한 글이면 링크·이름·주소를 넣고
   * 카카오 장소 검색으로 정확한 장소(지도 핀)까지 채운다. 지도 링크가 아니면 false.
   * 이미 적어 둔 이름·장소는 덮어쓰지 않는다.
   */
  const fillFromMapShare = (text: string) => {
    const share = parseMapShare(text);
    if (!share) return false;
    const fillTitle = (name: string) =>
      setTitle((prev) => (prev.trim() ? prev : name.slice(0, 40)));
    setLinks((prev) =>
      prev.some((l) => l.url === share.url) || prev.length >= MAX_LINKS
        ? prev
        : [
            ...prev,
            {
              url: share.url,
              title: share.name,
              site: MAP_APP_LABEL[share.app],
            },
          ]
    );
    if (share.name) fillTitle(share.name);
    if (share.address && !place) {
      setLocation((prev) => (prev.trim() ? prev : share.address!));
    }
    if (place) return true;

    setFindingPlace(true);
    void (async () => {
      try {
        let name = share.name;
        // 링크만 붙였으면 링크를 열어 이름을 찾는다
        if (!name) {
          const preview = await fetchLinkPreview(share.url);
          name = nameFromPage(preview.finalUrl, preview.title);
          if (name) {
            const found = name;
            fillTitle(found);
            setLinks((prev) =>
              prev.map((l) =>
                l.url === share.url ? { ...l, title: found } : l
              )
            );
          }
        }
        if (!name) {
          showAlert(
            '장소 이름을 찾지 못했어요',
            '링크는 넣어 뒀어요. 장소는 검색해서 골라 주세요'
          );
          return;
        }
        const picked = pickSharedPlace(
          await searchKakaoPlaces(name.slice(0, 50)),
          name,
          share.address
        );
        if (!picked) return;
        setPlace(picked);
        setLocation(picked.address);
        fillTitle(picked.name);
      } catch {
        // 장소 검색이 안 되면 이름·주소·링크만 남긴다
      } finally {
        setFindingPlace(false);
      }
    })();
    return true;
  };

  // 지도 앱에서 공유로 넘어왔으면 붙여넣었을 때와 똑같이 이름·장소·링크를 채운다 (화면이 열릴 때 한 번)
  const sharedMapDone = useRef(false);
  useEffect(() => {
    if (!sharedMap || sharedMapDone.current) return;
    sharedMapDone.current = true;
    fillFromMapShare(sharedMap);
  });

  const clearPlace = () => {
    setPlace(null);
    setLocation('');
  };

  const meta = KIND_META[kind];
  const categories = CATEGORIES_BY_KIND[kind];
  // 고른 사진을 받는 중이면 저장을 막는다 (받기 전에 저장하면 사진이 빠진다)
  // 공유로 사진이 넘어왔으면 받는 동안도 막는다
  const [photosLoading, setPhotosLoading] = useState(
    () => Boolean(sharedPhotos) && !editing
  );
  const canSave = title.trim().length > 0 && !photosLoading;

  // 공유로 넘어온 사진을 앱 폴더로 줄여 복사해서 사진 칸에 넣는다 (한 번만)
  const sharedPhotosTaken = useRef(false);
  useEffect(() => {
    if (!sharedPhotos || editing || sharedPhotosTaken.current) return;
    sharedPhotosTaken.current = true;
    void (async () => {
      const saved: RecordPhoto[] = [];
      const paths = sharedPhotoPaths(sharedPhotos);
      for (const path of paths) {
        try {
          saved.push({ uri: await saveSharedPhoto(path), path: null });
        } catch {
          // 못 읽은 사진은 빼고 나머지만 넣는다
        }
      }
      if (saved.length < paths.length) showPhotoLoadError();
      if (saved.length > 0) {
        setPhotos((now) => [...now, ...saved].slice(0, MAX_ITEM_PHOTOS));
      }
      setPhotosLoading(false);
    })();
  }, [sharedPhotos, editing]);

  /** 카테고리를 바꾸면 실내/실외도 그 카테고리 기본값으로 맞춘다 (직접 바꿀 수 있음) */
  const changeCategory = (next: CategoryKey) => {
    setCategory(next);
    setSetting(DEFAULT_SETTING[next]);
  };

  const changeKind = (next: BucketKind) => {
    setKind(next);
    // 고른 카테고리가 새 종류에 없으면 첫 번째로 바꾼다 ('기타'는 공통)
    if (!CATEGORIES_BY_KIND[next].some((c) => c.key === category)) {
      changeCategory(CATEGORIES_BY_KIND[next][0].key);
    }
  };

  // '자동으로 채우기'가 골라 준 분류인지 (직접 바꾸면 표시를 지운다)
  const [autoClassed, setAutoClassed] = useState(false);
  const touch =
    <T,>(change: (next: T) => void) =>
    (next: T) => {
      setAutoClassed(false);
      change(next);
    };

  /**
   * '자동으로 채우기': 이름만 보고 종류·카테고리·실내외, 장소, 할 것을 채운다.
   * 먼저 앱에 든 템플릿과 낱말로 채우고 (AI를 부르지 않는다), 그걸로 모자랄 때만 'AI로 채우기'를 보여 준다:
   * 이름에서 카테고리를 알아내지 못했거나, 같은 이름으로 한 번 더 눌렀을 때.
   * 장소는 뽑은 이름을 카카오에서 찾아 붙이고, 못 찾으면 지역만 적는다.
   * 이미 고른 장소·적어 둔 위치·할 것은 덮어쓰지 않는다 (할 것은 뒤에 붙인다).
   */
  const [filling, setFilling] = useState(false);
  /** 'AI로 채우기'를 보여 줄지 */
  const [aiFillOffered, setAiFillOffered] = useState(false);
  /** 마지막으로 자동으로 채운 이름 (같은 이름으로 또 누르면 마음에 안 든다는 뜻) */
  const lastLocalFill = useRef('');
  // 동의 팝업이 떠 있는 동안 또 눌러도 한 번만 돈다
  const fillBusy = useRef(false);

  const applyFill = async (fill: AiFill, keepPlace: boolean) => {
    if (fill.cls) {
      setKind(fill.cls.kind);
      setCategory(fill.cls.category);
      setSetting(fill.cls.setting);
      setAutoClassed(true);
    }
    if (fill.todos.length > 0) {
      // 기다리는 동안 쓴 줄을 지우지 않게 지금 목록 뒤에 붙인다
      setTodos((prev) =>
        [
          ...prev,
          ...fill.todos.map((text) => ({
            id: newTodoId(),
            text,
            done: false,
          })),
        ].slice(0, MAX_TODOS)
      );
    }
    if (!keepPlace) {
      // 이름이 맞는 장소를 찾았을 때만 핀을 붙이고, 아니면 지역 글자만 적는다
      const found = fill.placeQuery
        ? pickAiPlace(
            await searchKakaoPlaces(fill.placeQuery).catch(() => []),
            fill.placeQuery
          )
        : null;
      if (found) {
        setPlace((prev) => prev ?? found);
        setLocation((prev) => (prev.trim() ? prev : found.address));
      } else if (fill.location) {
        setLocation((prev) => (prev.trim() ? prev : fill.location));
      }
    }
  };

  const fill = async (useAi: boolean) => {
    if (fillBusy.current) return;
    fillBusy.current = true;
    try {
      if (useAi && !(await ensureAiConsent())) return;
      setFilling(true);
      // 누를 때 이미 장소를 골랐거나 위치를 적어 뒀으면 장소는 건드리지 않는다
      const keepPlace = !!place || location.trim() !== '';
      const written = todos.filter((t) => t.text.trim() !== '');
      const name = title.trim();
      const room = MAX_TODOS - written.length;
      const existing = written.map((t) => t.text);
      if (useAi) {
        await applyFill(await fillFromTitle(name, existing, room), keepPlace);
      } else {
        const local = fillLocally(name, existing, room);
        if (!local.matched || lastLocalFill.current === name) {
          setAiFillOffered(true);
        }
        lastLocalFill.current = name;
        await applyFill(local, keepPlace);
      }
    } catch (e) {
      showAlert('채우지 못했어요', errorMessage(e));
    } finally {
      setFilling(false);
      fillBusy.current = false;
    }
  };

  // 빠르게 두 번 눌러도 한 번만 담는다 (화면이 닫히는 동안 또 눌릴 수 있다)
  const saved = useRef(false);
  const save = (evenIfSame = false) => {
    if (!canSave || saved.current) return;
    // 새로 담을 때 같은 것이 이미 있으면 한 번 알려준다
    const same =
      editing || evenIfSame
        ? null
        : findDuplicate(useBucketStore.getState().items, { title, place });
    if (same) {
      showAlert(
        '이미 담아 뒀어요',
        same.by === 'title'
          ? `'${same.item.title}'이(가) 목록에 있어요.`
          : `같은 장소로 담은 '${same.item.title}'이(가) 있어요.`,
        [
          { text: '취소', style: 'cancel' },
          {
            text: '담아 둔 것 보기',
            // 쓰던 내용은 그대로 두고 위에 연다
            onPress: () =>
              router.push({
                pathname: '/item/[id]',
                params: { id: same.item.id },
              }),
          },
          { text: '그래도 담기', onPress: () => save(true) },
        ]
      );
      return;
    }
    saved.current = true;
    const input = {
      kind,
      title: title.trim(),
      category,
      setting,
      location: location.trim(),
      place,
      memo: memo.trim(),
      links,
      goal,
      repeat,
      photos,
      // 빈 줄은 빼고 앞뒤 공백을 지운다
      todos: todos
        .map((t) => ({ ...t, text: t.text.trim() }))
        .filter((t) => t.text !== ''),
    };
    if (editing) {
      updateItem(editing.id, input);
    } else {
      const id = addItem(input);
      hapticSuccess();
      showToast('목록에 담았어요', {
        label: '보기',
        onPress: () => router.push({ pathname: '/item/[id]', params: { id } }),
      });
    }
    // 목표 날짜 알림을 골랐으면 알림 권한을 물어본다 (이미 있으면 그냥 넘어간다)
    if (goal && goal.remind.length > 0) {
      void ensureReminderPermission(true).catch(() => {});
    }
    leave();
  };

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-background">
      <NavBar
        title={editing ? '버킷리스트 수정' : '버킷리스트 담기'}
        right={editing ? null : <OtherWays />}
      />
      {/* 키보드 높이만큼 아래를 비워서 입력칸과 버튼을 키보드 위로 올린다 */}
      <View className="flex-1" style={{ paddingBottom: keyboardHeight }}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          ref={scrollRef}
          onScroll={onScroll}
          scrollEventThrottle={16}
          contentContainerClassName="gap-6 px-5 pb-8 pt-2"
          keyboardShouldPersistTaps="handled"
        >
          {showTarget ? (
            <View>
              <FieldLabel>담을 공간</FieldLabel>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerClassName="gap-2"
              >
                {[
                  ...spaces,
                  ...(showLocal ? [{ id: null, name: PERSONAL.name }] : []),
                ].map((s) => (
                  <Chip
                    key={s.id ?? 'local'}
                    label={s.name}
                    selected={s.id === targetId}
                    onPress={() => enterSpaceOf(s.id)}
                  />
                ))}
              </ScrollView>
            </View>
          ) : null}
          <Segmented
            options={KIND_OPTIONS}
            value={kind}
            onChange={touch(changeKind)}
          />

          <View>
            <View className="flex-row items-start justify-between">
              <FieldLabel>{meta.question}</FieldLabel>
              <View className="flex-row items-center gap-3">
                {aiFillOffered ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{
                      busy: filling,
                      disabled: !title.trim(),
                    }}
                    disabled={filling || !title.trim()}
                    hitSlop={8}
                    onPress={() => void fill(true)}
                    className={cn(
                      'flex-row items-center gap-1 active:opacity-60',
                      !title.trim() && 'opacity-40'
                    )}
                  >
                    <Icon as={Sparkles} size={14} className="text-primary" />
                    <Text weight="600" size={13} className="text-primary">
                      AI로 채우기
                    </Text>
                  </Pressable>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{
                    busy: filling,
                    disabled: !title.trim(),
                  }}
                  disabled={filling || !title.trim()}
                  hitSlop={8}
                  onPress={() => void fill(false)}
                  className={cn(
                    'flex-row items-center gap-1 active:opacity-60',
                    !title.trim() && 'opacity-40'
                  )}
                >
                  <Icon as={Wand2} size={14} className="text-primary" />
                  <Text weight="600" size={13} className="text-primary">
                    {filling ? '채우는 중…' : '자동으로 채우기'}
                  </Text>
                </Pressable>
              </View>
            </View>
            <TextField
              value={title}
              onChangeText={(next) => {
                // 지도 앱 공유 글을 붙여넣었으면 (한 번에 여러 글자) 이름·장소·링크를 채운다
                if (next.length - title.length > 5 && fillFromMapShare(next)) {
                  return;
                }
                setTitle(next.slice(0, 40));
              }}
              placeholder={meta.placeholder}
              autoFocus={!editing}
              returnKeyType="next"
              onFocus={ensureFocusedVisible}
            />
            {findingPlace ? (
              <Text variant="muted" size={12} className="mt-2">
                지도 링크에서 장소를 찾고 있어요…
              </Text>
            ) : !editing && !title ? (
              <Text variant="muted" size={12} className="mt-2">
                네이버지도·카카오맵에서 &apos;공유 → 복사&apos;한 걸 붙여넣으면
                장소까지 채워져요
              </Text>
            ) : null}
          </View>

          <TodoListField
            todos={todos}
            onChange={setTodos}
            onFocus={ensureFocusedVisible}
            onPickPlace={openTodoSearch}
          />

          <ItemPhotosField
            photos={photos}
            onChange={setPhotos}
            onRemove={discardNewPhoto}
            onLoadingChange={setPhotosLoading}
          />

          <View>
            <FieldLabel>
              {autoClassed ? '카테고리 (자동으로 골랐어요)' : '카테고리'}
            </FieldLabel>
            <View className="flex-row flex-wrap gap-2">
              {categories.map((c) => (
                <Chip
                  key={c.key}
                  category={c.key}
                  label={c.label}
                  selected={category === c.key}
                  onPress={() => touch(changeCategory)(c.key)}
                />
              ))}
            </View>
          </View>

          <View>
            <FieldLabel>실내에서 해요, 밖에서 해요?</FieldLabel>
            <Segmented
              options={SETTING_OPTIONS}
              value={setting}
              onChange={touch(setSetting)}
            />
            <Text variant="muted" size={12} className="mt-2">
              비 오는 날에는 &apos;오늘 뭐 하지&apos;에서 실외를 빼고 뽑아요
            </Text>
          </View>

          <PlaceField
            label={meta.locationLabel}
            placeholder={meta.locationPlaceholder}
            place={place}
            location={location}
            onChangeLocation={setLocation}
            onSearch={openSearch}
            onClear={clearPlace}
            onFocus={ensureFocusedVisible}
          />

          <View>
            <FieldLabel>메모 (선택)</FieldLabel>
            <TextArea
              value={memo}
              onChangeText={setMemo}
              placeholder={
                kind === 'place'
                  ? '예약 필수, 웨이팅 김, 크림 파스타가 유명함'
                  : '준비물, 하고 싶은 이유'
              }
              maxLength={300}
              onFocus={ensureFocusedVisible}
            />
          </View>

          <LinksField
            links={links}
            setLinks={setLinks}
            onFocus={ensureFocusedVisible}
            onMapShare={fillFromMapShare}
          />

          <GoalField value={goal} onChange={setGoal} />

          <RepeatField value={repeat} onChange={setRepeat} />
        </ScrollView>

        <BottomBar>
          <Button
            label={
              photosLoading ? '사진 받는 중…' : editing ? '저장하기' : '담기'
            }
            disabled={!canSave}
            onPress={() => save()}
          />
        </BottomBar>
      </View>
    </SafeAreaView>
  );
}
