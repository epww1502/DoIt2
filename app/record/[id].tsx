import dayjs from 'dayjs';
import { Image } from 'expo-image';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  SearchX,
  X,
} from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useLinkedAnniversary } from '@/hooks/useLinkedAnniversary';
import { useTogether } from '@/hooks/useTogether';
import { nextYearOf } from '@/lib/anniversary/link';
import { askNextYear } from '@/lib/anniversary/nextYear';
import { Button, Icon, NavBar, Text, TextField } from '@/components/atoms';
import { TextArea } from '@/components/atoms/TextArea';
import { parseWon, wonInputText } from '@/lib/bucket/cost';
import { BottomBar } from '@/components/bucket/BottomBar';
import { DatePickerSheet } from '@/components/bucket/DatePickerSheet';
import { EmptyState } from '@/components/bucket/EmptyState';
import { FieldLabel } from '@/components/bucket/FieldLabel';
import { PlaceField } from '@/components/bucket/PlaceField';
import {
  photoImageSource,
  usePhotoSource,
} from '@/components/bucket/DonePhoto';
import { RATING_LABELS, StarRating } from '@/components/bucket/StarRating';
import { useKeyboardAwareForm } from '@/hooks/useKeyboardHeight';
import { DATE_FORMAT, todayKey } from '@/lib/date';
import { PhotoLoadingThumb } from '@/components/bucket/ItemPhotosField';
import {
  deletePhoto,
  pickPhotos,
  showSomePhotosFailed,
  showPhotoLoadError,
} from '@/lib/bucket/photo';
import {
  DEFAULT_GOAL_REMIND,
  dayCount,
  KIND_META,
  MAX_RECORD_PHOTOS,
  MAX_SHARED_RECORD_PHOTOS,
  recordPhotos,
  withRecordPhotos,
  type PlaceInfo,
  type RecordPhoto,
} from '@/lib/bucket/types';
import { useBucketItem, useBucketStore } from '@/store/useBucketStore';
import { useMemberLookup } from '@/store/useMembersStore';
import { openPhotoViewer } from '@/store/usePhotoViewerStore';
import { PersonAvatar } from '@/components/space/PersonAvatar';
import { useReviewCtx } from '@/hooks/useReviewCtx';
import {
  allRecordPhotos,
  myReview,
  reviewPhotos,
  sharedRecordPhotos,
  visibleReviews,
  type AuthoredPhoto,
} from '@/lib/bucket/reviews';
import { showErrorAlert } from '@/lib/errors';
import { cancelNewRecord, noteNewRecord } from '@/lib/storeReview';
import { showAlert } from '@/lib/dialog';
import { showToast } from '@/lib/toast';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { hapticSelect, hapticSuccess } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { usePlacePickStore } from '@/store/usePlacePickStore';

const NO_LINK = { anniversary: null };

/** 함께한 기록 남기기 / 수정 */
export default function RecordFormScreen() {
  const together = useTogether();
  const { id } = useLocalSearchParams<{ id: string }>();
  const item = useBucketItem(id);
  const recordDone = useBucketStore((state) => state.recordDone);
  const saveMyReview = useBucketStore((state) => state.saveMyReview);
  const saved = item?.done;
  const linked = useLinkedAnniversary(item ?? NO_LINK);
  const { keyboardHeight, scrollRef, onScroll, ensureFocusedVisible } =
    useKeyboardAwareForm();
  // 공간에서는 날짜·사진은 함께, 별점·소감은 내 것만 고친다
  const reviewCtx = useReviewCtx();
  const inSpace = reviewCtx.inSpace;
  const mine = item ? myReview(item, reviewCtx.userId) : null;
  /** 다른 사람이 먼저 기록했고 나는 아직 평가 전 */
  const awaitingMine = inSpace && Boolean(saved) && !mine;
  const others = item
    ? visibleReviews(item).filter((r) => r.userId !== reviewCtx.userId)
    : [];
  const member = useMemberLookup(useBucketStore((s) => s.spaceId));

  const [date, setDate] = useState(saved?.date ?? todayKey());
  // 고른 사진을 받는 중 (iCloud 사진은 몇 초~수십 초 걸린다). 받는 동안은 저장을 막는다
  const [photosLoading, setPhotosLoading] = useState(false);
  const [rating, setRating] = useState(
    (inSpace ? mine?.rating : saved?.rating) ?? 5
  );
  const [review, setReview] = useState(
    (inSpace ? mine?.review : saved?.review) ?? ''
  );
  // 사진들. uri: 이 휴대폰의 사진 파일, path: 서버에 올라간 사진 (상대가 올린 사진이면 path만 있다)
  // 공간에서는 내가 올린 사진만 (다른 사람 사진은 아래에서 보기만)
  const [photos, setPhotos] = useState<RecordPhoto[]>(() =>
    inSpace ? reviewPhotos(mine) : recordPhotos(saved)
  );
  // 공간: 일지에 보일 대표 사진 (서버 경로). 사진을 꾹 눌러 고른다
  const [coverPath, setCoverPath] = useState<string | null>(
    saved?.coverPath ?? null
  );
  // 쓴 돈 (입력칸 글자. 숫자만 남긴다)
  const [costText, setCostText] = useState(wonInputText(saved?.cost));
  const [saving, setSaving] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  // 기간으로 기록하기: 시작한 날 (끄면 null). 시작하기로 시작한 항목이면 처음부터 켜져 있다
  const [startDate, setStartDate] = useState<string | null>(
    saved ? (saved.startDate ?? null) : (item?.started?.date ?? null)
  );
  const [startPickerOpen, setStartPickerOpen] = useState(false);
  // 장소 (항목에 붙어 있는 값). 기록하면서 새로 붙이거나 바꿀 수 있다
  const updateItem = useBucketStore((state) => state.updateItem);
  const [place, setPlace] = useState<PlaceInfo | null>(item?.place ?? null);
  const [location, setLocation] = useState(item?.location ?? '');

  // 장소 검색 화면에서 고르고 돌아오면 받아서 채운다
  const takePicked = usePlacePickStore((state) => state.take);
  useFocusEffect(
    useCallback(() => {
      const picked = takePicked();
      if (!picked) return;
      setPlace(picked);
      setLocation(picked.address);
    }, [takePicked])
  );

  /** 이번 화면에서 새로 고른 사진이면 지운다 (저장된 사진은 저장할 때 정리) */
  const savedUris = new Set(
    (inSpace ? reviewPhotos(mine) : recordPhotos(saved)).map((p) => p.uri)
  );
  const discardNewPhoto = (uri: string | null) => {
    if (uri && !savedUris.has(uri)) deletePhoto(uri);
  };
  const discardNewPhotos = () => {
    for (const photo of photos) discardNewPhoto(photo.uri);
  };

  // 처음과 달라진 게 있으면 나가기 전에 묻는다
  const form = JSON.stringify([
    date,
    startDate,
    rating,
    review.trim(),
    costText,
    photos,
    coverPath,
    place,
    location.trim(),
  ]);
  const [initialForm] = useState(form);
  const leave = useLeaveGuard({
    dirty: form !== initialForm,
    saving,
    onDiscard: discardNewPhotos,
  });

  if (!item) {
    return (
      <SafeAreaView edges={['top']} className="flex-1 bg-background">
        <NavBar />
        <EmptyState
          icon={SearchX}
          title="찾을 수 없어요"
          description="이미 지운 항목일 수 있어요."
        />
      </SafeAreaView>
    );
  }

  const isToday = date === todayKey();
  // 끝난 날을 시작한 날보다 앞으로 옮기면 시작한 날도 같이 당긴다
  const changeDate = (next: string) => {
    setDate(next);
    if (startDate && startDate > next) setStartDate(next);
  };
  const moveDate = (days: number) =>
    changeDate(dayjs(date).add(days, 'day').format(DATE_FORMAT));
  // 기간 칸 날짜: 둘 다 올해면 '10월 29일 (목)', 아니면 '25.12.30 (화)'
  const rangeLabel = (value: string) => {
    const thisYear = dayjs().year();
    const crossYear =
      dayjs(startDate ?? date).year() !== thisYear ||
      dayjs(date).year() !== thisYear;
    return dayjs(value).format(crossYear ? 'YY.M.D (dd)' : 'M월 D일 (dd)');
  };
  const togglePeriod = (on: boolean) =>
    setStartDate(
      on ? dayjs(date).subtract(1, 'day').format(DATE_FORMAT) : null
    );

  // 공간: 다른 사람(과 예전 기록에 함께 붙어 있던) 사진. 모두 합쳐 15장까지
  const otherPhotos: AuthoredPhoto[] = inSpace
    ? allRecordPhotos(item).filter((p) => p.by !== reviewCtx.userId)
    : [];
  const photoLimit = inSpace
    ? Math.max(
        0,
        Math.min(
          MAX_RECORD_PHOTOS,
          MAX_SHARED_RECORD_PHOTOS - otherPhotos.length
        )
      )
    : MAX_RECORD_PHOTOS;
  // 다른 사람 사진이 많아서 내 몫이 5장보다 적어졌다
  const sharedFull = inSpace && photoLimit < MAX_RECORD_PHOTOS;

  // 지금 대표 사진 (저장하면 일지에 이 사진이 보인다).
  // 나만 보기: 첫 장. 공간: 고른 사진, 없으면 처음 올라온 사진 (지금 고친 내 사진까지 넣어서)
  const coverPhoto: RecordPhoto | undefined = inSpace
    ? (allRecordPhotos({
        ...item,
        done: item.done ? { ...item.done, coverPath } : item.done,
        reviews: (item.reviews ?? []).map((r) =>
          r.userId === reviewCtx.userId ? { ...r, photos } : r
        ),
      })[0] ?? photos[0])
    : photos[0];
  const isCover = (photo: RecordPhoto) =>
    !!coverPhoto &&
    ((!!photo.path && photo.path === coverPhoto.path) ||
      (!!photo.uri && photo.uri === coverPhoto.uri));
  const totalPhotos = photos.length + otherPhotos.length;

  /** 꾹 누른 사진을 대표로 */
  const makeCover = (photo: RecordPhoto) => {
    if (isCover(photo)) return;
    if (!inSpace) {
      hapticSelect();
      setPhotos((prev) => [photo, ...prev.filter((p) => p !== photo)]);
      return;
    }
    // 공간 대표는 서버 경로로 정한다 (새로 고른 사진은 아직 경로가 없다)
    if (!photo.path) {
      showAlert(
        '저장한 뒤에 대표로 정할 수 있어요',
        '새로 고른 사진은 기록을 저장해서 올라간 다음에 대표 사진으로 정할 수 있어요.'
      );
      return;
    }
    hapticSelect();
    setCoverPath(photo.path);
  };

  const addPhotos = async () => {
    if (photosLoading) return;
    setPhotosLoading(true);
    try {
      const { uris, failed } = await pickPhotos(photoLimit - photos.length);
      if (uris.length === 0) return;
      // 새 사진은 아직 서버 경로가 없다 (저장할 때 올린다)
      setPhotos((prev) => [
        ...prev,
        ...uris.map((uri) => ({ uri, path: null })),
      ]);
      showSomePhotosFailed(failed);
    } catch {
      showPhotoLoadError();
    } finally {
      setPhotosLoading(false);
    }
  };

  const removePhotoAt = (index: number) => {
    discardNewPhoto(photos[index]?.uri ?? null);
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const openSearch = () =>
    router.push({
      pathname: '/item/search-place',
      params: { q: place?.name ?? (location.trim() || item.title) },
    });

  const clearPlace = () => {
    setPlace(null);
    setLocation('');
  };

  const save = async () => {
    setSaving(true);
    try {
      // 장소가 바뀌었으면 항목에 먼저 반영한다 (기록 저장이 같은 항목을 서버에 올린다)
      const nextLocation = location.trim();
      if (place !== item.place || nextLocation !== item.location) {
        updateItem(item.id, { place, location: nextLocation });
      }
      const record = {
        date,
        startDate,
        rating,
        review: review.trim(),
        cost: parseWon(costText),
        coverPath: inSpace ? coverPath : null,
        photoUri: null,
      };
      // 수정이 아니라 새 기록이면 첫 화면에 알린다 (첫 기록 세기, 별점 요청)
      if (!saved) noteNewRecord();
      // 매년 하기로 해 둔 것이 해마다 오는 기념일의 것이면 다음 해에도 넣을지 묻는다
      const link = item.anniversary;
      const next =
        !saved && item.repeat && link && linked
          ? nextYearOf(linked.anniversary, link.date, todayKey())
          : null;
      let renewed: string | null;
      if (inSpace) {
        // 기록에는 예전에 함께 붙어 있던 사진만 남기고, 내 사진은 내 평가에
        renewed = await recordDone(
          item.id,
          withRecordPhotos(record, sharedRecordPhotos(item)),
          photos
        );
      } else {
        renewed = await recordDone(item.id, withRecordPhotos(record, photos));
      }
      if (!saved) {
        hapticSuccess();
        const all = useBucketStore.getState().items;
        const count = all.filter((it) => it.done).length;
        showToast(`해냈어요! ${all.length}개 중 ${count}개째예요`);
      }
      leave();
      if (renewed && next && link && linked) {
        askNextYear({
          itemId: renewed,
          anniversaryId: link.id,
          kind: linked.anniversary.kind,
          next,
          remind: item.goal?.remind ?? DEFAULT_GOAL_REMIND,
          added: link.added,
        });
      }
    } catch (e) {
      cancelNewRecord();
      showErrorAlert('저장하지 못했어요', e, save);
    } finally {
      setSaving(false);
    }
  };

  /** 다른 사람이 남긴 기록에 내 평가 없이 함께한 것으로 넘기기 */
  const skip = () => {
    discardNewPhotos();
    saveMyReview(item.id, { rating: null, review: '' });
    leave();
  };

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-background">
      <NavBar
        title={
          awaitingMine
            ? '내 평가 남기기'
            : saved
              ? '기록 수정'
              : together
                ? '함께한 기록'
                : '기록 남기기'
        }
      />
      {/* 키보드 높이만큼 아래를 비워서 입력칸과 버튼을 키보드 위로 올린다 */}
      <View className="flex-1" style={{ paddingBottom: keyboardHeight }}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          ref={scrollRef}
          onScroll={onScroll}
          scrollEventThrottle={16}
          contentContainerClassName="gap-7 px-5 pb-8 pt-2"
          keyboardShouldPersistTaps="handled"
        >
          <Text weight="700" size={22}>
            {item.title}, 어땠어요?
          </Text>

          <View>
            {/* 오른쪽 '기간'을 체크하면 날짜 칸이 시작한 날 ~ 끝난 날로 바뀐다 */}
            <View className="mb-2 flex-row items-center justify-between">
              <Text weight="600" size={14} className="text-muted-foreground">
                {KIND_META[item.kind].whenQuestion}
              </Text>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: startDate !== null }}
                accessibilityLabel="기간으로 기록하기"
                hitSlop={10}
                onPress={() => togglePeriod(startDate === null)}
                className="flex-row items-center gap-1.5 active:opacity-60"
              >
                <View
                  className={
                    startDate
                      ? 'h-[18px] w-[18px] items-center justify-center rounded-[5px] bg-primary'
                      : 'h-[18px] w-[18px] rounded-[5px] border-[1.5px] border-muted-foreground'
                  }
                >
                  {startDate ? (
                    <Icon
                      as={Check}
                      size={13}
                      strokeWidth={3}
                      className="text-primary-foreground"
                    />
                  ) : null}
                </View>
                <Text
                  weight="600"
                  size={14}
                  className={
                    startDate ? 'text-primary' : 'text-muted-foreground'
                  }
                >
                  기간
                </Text>
              </Pressable>
            </View>
            {startDate ? (
              // 기간: 시작한 날 ~ 끝난 날 · n일 (각 날짜를 누르면 달력)
              <View className="h-12 flex-row items-center rounded-xl border border-input bg-card px-2">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="시작한 날 고르기"
                  hitSlop={6}
                  onPress={() => setStartPickerOpen(true)}
                  className="h-10 flex-1 items-center justify-center active:opacity-60"
                >
                  <Text weight="600" size={15}>
                    {rangeLabel(startDate)}
                  </Text>
                </Pressable>
                <Text weight="600" size={15} className="text-muted-foreground">
                  ~
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="끝난 날 고르기"
                  hitSlop={6}
                  onPress={() => setPickerOpen(true)}
                  className="h-10 flex-1 items-center justify-center active:opacity-60"
                >
                  <Text weight="600" size={15}>
                    {rangeLabel(date)}
                  </Text>
                </Pressable>
                <View className="rounded-full bg-background px-2.5 py-1">
                  <Text weight="700" size={13} className="text-primary">
                    {dayCount(startDate, date)}일
                  </Text>
                </View>
              </View>
            ) : (
              <View className="h-12 flex-row items-center justify-between rounded-xl border border-input bg-card px-2">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="하루 전"
                  hitSlop={6}
                  onPress={() => moveDate(-1)}
                  className="h-10 w-10 items-center justify-center"
                >
                  <Icon as={ChevronLeft} size={20} />
                </Pressable>
                {/* 날짜를 누르면 달력이 열린다 (일 → 월 → 연으로 넓혀 고를 수 있다) */}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="날짜 고르기"
                  hitSlop={6}
                  onPress={() => setPickerOpen(true)}
                  className="h-10 flex-1 flex-row items-center justify-center gap-1.5 active:opacity-60"
                >
                  <Icon
                    as={CalendarDays}
                    size={16}
                    className="text-muted-foreground"
                  />
                  <Text weight="600" size={16}>
                    {dayjs(date).format('YYYY년 M월 D일 (dd)')}
                    {isToday ? ' · 오늘' : ''}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="하루 뒤"
                  hitSlop={6}
                  disabled={isToday}
                  onPress={() => moveDate(1)}
                  className="h-10 w-10 items-center justify-center"
                >
                  <Icon
                    as={ChevronRight}
                    size={20}
                    className={isToday ? 'text-muted' : 'text-foreground'}
                  />
                </Pressable>
              </View>
            )}
          </View>

          <PlaceField
            label={KIND_META[item.kind].locationLabel}
            placeholder={KIND_META[item.kind].locationPlaceholder}
            place={place}
            location={location}
            onChangeLocation={setLocation}
            onSearch={openSearch}
            onClear={clearPlace}
            onFocus={ensureFocusedVisible}
          />

          {others.length > 0 ? (
            // 먼저 남긴 다른 사람들의 평가 (참고용)
            <View className="gap-2 rounded-2xl p-4 bg-accent">
              <Text weight="600" size={13} className="text-muted-foreground">
                다른 사람의 평가
              </Text>
              {others.map((r) => {
                const who = member(r.userId);
                return (
                  <View key={r.userId} className="flex-row items-start gap-2">
                    <PersonAvatar imagePath={who.avatarPath} size={24} />
                    <View className="flex-1 gap-0.5">
                      <View className="flex-row items-center gap-2">
                        <Text weight="600" size={13}>
                          {who.name}
                        </Text>
                        {r.rating ? (
                          <StarRating value={r.rating} size={12} />
                        ) : null}
                      </View>
                      {r.review ? <Text size={13}>{r.review}</Text> : null}
                    </View>
                  </View>
                );
              })}
            </View>
          ) : null}

          <View className="items-center gap-2">
            {inSpace ? (
              <Text variant="muted" size={13}>
                내 별점
              </Text>
            ) : null}
            <StarRating value={rating} onChange={setRating} size={36} />
            <Text weight="600" className="text-primary">
              {RATING_LABELS[rating]}
            </Text>
          </View>

          <View>
            <FieldLabel>{inSpace ? '내 한 줄 소감' : '한 줄 후기'}</FieldLabel>
            <TextArea
              value={review}
              onChangeText={setReview}
              placeholder="오늘의 한 줄을 남겨봐요"
              maxLength={200}
              onFocus={ensureFocusedVisible}
            />
          </View>

          <View>
            <FieldLabel>
              {inSpace ? '함께 쓴 돈 (선택)' : '쓴 돈 (선택)'}
            </FieldLabel>
            <View className="flex-row items-center gap-2">
              <TextField
                value={costText}
                onChangeText={(text) =>
                  setCostText(wonInputText(parseWon(text)))
                }
                placeholder="예) 32,000"
                keyboardType="number-pad"
                maxLength={11}
                onFocus={ensureFocusedVisible}
                className="flex-1"
              />
              <Text weight="600">원</Text>
            </View>
            {inSpace ? (
              <Text variant="muted" size={12} className="pt-1.5">
                공간 사람 모두에게 보이고, 누구나 고칠 수 있어요
              </Text>
            ) : null}
          </View>

          <View>
            <FieldLabel>
              {`${inSpace ? '내 사진' : '사진'} (선택, ${photos.length}/${photoLimit})`}
            </FieldLabel>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerClassName="gap-2"
            >
              {photos.map((photo, i) => (
                <PhotoThumb
                  key={photo.path ?? photo.uri ?? i}
                  photo={photo}
                  cover={totalPhotos > 1 && isCover(photo)}
                  onLongPress={() => makeCover(photo)}
                  onRemove={() => removePhotoAt(i)}
                />
              ))}
              {photosLoading ? (
                <PhotoLoadingThumb />
              ) : photos.length < photoLimit ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="사진 추가하기"
                  onPress={() => void addPhotos()}
                  className="items-center justify-center gap-1 rounded-2xl border border-dashed border-muted active:opacity-70"
                  style={{ width: THUMB_SIZE, height: THUMB_SIZE }}
                >
                  <Icon
                    as={ImagePlus}
                    size={24}
                    className="text-muted-foreground"
                  />
                  <Text variant="muted" size={12}>
                    사진 추가
                  </Text>
                </Pressable>
              ) : null}
            </ScrollView>
            {inSpace ? (
              <Text size={12} className="mt-2 text-muted-foreground">
                {sharedFull
                  ? `한 기록에는 모두 합쳐 ${MAX_SHARED_RECORD_PHOTOS}장까지 올릴 수 있어요`
                  : `함께한 사람마다 ${MAX_RECORD_PHOTOS}장씩 따로 올릴 수 있어요`}
              </Text>
            ) : null}
            {totalPhotos > 1 ? (
              <Text size={12} className="mt-1 text-muted-foreground">
                {inSpace
                  ? '사진을 꾹 누르면 일지에 보일 대표 사진으로 정해요 (함께한 사람 사진도)'
                  : '사진을 꾹 누르면 일지에 보일 대표 사진으로 정해요'}
              </Text>
            ) : null}
          </View>

          {otherPhotos.length > 0 ? (
            <OthersPhotos
              photos={otherPhotos}
              member={member}
              itemId={item.id}
              isCover={isCover}
              onMakeCover={makeCover}
            />
          ) : null}
        </ScrollView>

        <BottomBar>
          <Button
            label={
              photosLoading
                ? '사진 받는 중…'
                : saving
                  ? '저장하는 중…'
                  : awaitingMine
                    ? '내 평가 저장하기'
                    : '기록 저장하기'
            }
            disabled={saving || photosLoading}
            onPress={() => void save()}
          />
          {awaitingMine ? (
            <Button
              label="평가 없이 넘기기"
              variant="ghost"
              size="md"
              disabled={saving}
              onPress={skip}
            />
          ) : null}
        </BottomBar>
      </View>
      <DatePickerSheet
        visible={pickerOpen}
        value={date}
        onChange={changeDate}
        onClose={() => setPickerOpen(false)}
      />
      <DatePickerSheet
        visible={startPickerOpen}
        value={startDate ?? date}
        onChange={setStartDate}
        onClose={() => setStartPickerOpen(false)}
        maxDate={date}
      />
    </SafeAreaView>
  );
}

/** 사진 칸 크기 */
const THUMB_SIZE = 96;
/** 다른 사람 사진 칸 크기 (보기만) */
const SMALL_THUMB_SIZE = 56;

/** 공간: 다른 사람이 올린 사진. 사람마다 한 줄씩, 보기만 한다 */
function OthersPhotos({
  photos,
  member,
  itemId,
  isCover,
  onMakeCover,
}: {
  photos: AuthoredPhoto[];
  member: ReturnType<typeof useMemberLookup>;
  itemId: string;
  isCover: (photo: RecordPhoto) => boolean;
  /** 꾹 누르면 대표 사진으로 */
  onMakeCover: (photo: RecordPhoto) => void;
}) {
  const authors: (string | null)[] = [];
  for (const p of photos) if (!authors.includes(p.by)) authors.push(p.by);
  // 크게 보기에서는 올린 사람 순서대로 모두 넘겨 본다
  const ordered = authors.flatMap((by) => photos.filter((p) => p.by === by));
  const open = (photo: AuthoredPhoto) =>
    openPhotoViewer(
      ordered.map((p) => ({
        ...p,
        caption: p.by ? `${member(p.by).name}의 사진` : null,
        itemId,
      })),
      ordered.indexOf(photo)
    );
  return (
    <View className="gap-3">
      <FieldLabel>함께한 사람 사진</FieldLabel>
      {authors.map((by) => {
        const mineOf = photos.filter((p) => p.by === by);
        const who = by ? member(by) : null;
        return (
          <View key={by ?? 'shared'} className="gap-2">
            <View className="flex-row items-center gap-1.5">
              {who ? (
                <PersonAvatar imagePath={who.avatarPath} size={20} />
              ) : null}
              <Text weight="600" size={13}>
                {who ? who.name : '함께한 기록'}
              </Text>
              <Text variant="muted" size={12}>
                {`${mineOf.length}장 · 보기만`}
              </Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerClassName="gap-1.5"
            >
              {mineOf.map((photo, i) => (
                <SmallThumb
                  key={photo.path ?? photo.uri ?? i}
                  photo={photo}
                  cover={isCover(photo)}
                  onPress={() => open(photo)}
                  onLongPress={() => onMakeCover(photo)}
                />
              ))}
            </ScrollView>
          </View>
        );
      })}
    </View>
  );
}

/** 누르면 크게 보기, 꾹 누르면 대표 사진으로 */
function SmallThumb({
  photo,
  cover,
  onPress,
  onLongPress,
}: {
  photo: RecordPhoto;
  cover: boolean;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const uri = usePhotoSource(photo.uri, photo.path);
  return (
    <Pressable
      accessibilityRole="imagebutton"
      accessibilityLabel={cover ? '대표 사진, 크게 보기' : '사진 크게 보기'}
      accessibilityHint="꾹 누르면 대표 사진으로 정해요"
      onPress={onPress}
      onLongPress={onLongPress}
      className={cn(
        'overflow-hidden rounded-xl bg-accent active:opacity-70',
        cover && 'border-2 border-primary'
      )}
      style={{ width: SMALL_THUMB_SIZE, height: SMALL_THUMB_SIZE }}
    >
      <Image
        source={photoImageSource(uri)}
        style={{ width: '100%', height: '100%' }}
        contentFit="cover"
      />
      {cover ? <CoverBadge /> : null}
    </Pressable>
  );
}

/** 사진 왼쪽 아래 '대표' 표시 */
function CoverBadge() {
  return (
    <View className="absolute bottom-1 left-1 rounded-full bg-primary px-1.5 py-0.5">
      <Text size={10} weight="700" className="text-white">
        대표
      </Text>
    </View>
  );
}

/** 기록 사진 한 칸: 오른쪽 위 X로 빼고, 꾹 누르면 대표로. 대표 사진엔 '대표' 표시 */
function PhotoThumb({
  photo,
  cover,
  onLongPress,
  onRemove,
}: {
  photo: RecordPhoto;
  cover: boolean;
  /** 꾹 누르면 대표 사진으로 */
  onLongPress: () => void;
  onRemove: () => void;
}) {
  const uri = usePhotoSource(photo.uri, photo.path);
  return (
    <Pressable
      accessibilityRole="imagebutton"
      accessibilityLabel={cover ? '대표 사진' : '사진'}
      accessibilityHint="꾹 누르면 대표 사진으로 정해요"
      onLongPress={onLongPress}
      className={cn(
        'overflow-hidden rounded-2xl bg-accent active:opacity-80',
        cover && 'border-2 border-primary'
      )}
      style={{ width: THUMB_SIZE, height: THUMB_SIZE }}
    >
      <Image
        source={photoImageSource(uri)}
        style={{ width: '100%', height: '100%' }}
        contentFit="cover"
      />
      {cover ? <CoverBadge /> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="사진 빼기"
        hitSlop={6}
        onPress={onRemove}
        className="absolute right-1.5 top-1.5 h-6 w-6 items-center justify-center rounded-full bg-black/60"
      >
        <Icon as={X} size={14} className="text-white" />
      </Pressable>
    </Pressable>
  );
}
