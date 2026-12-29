import { router, useFocusEffect } from 'expo-router';
import { Check, ImagePlus } from 'lucide-react-native';
import { useCallback, useMemo, useRef, useState } from 'react';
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
import type { SegmentedOption } from '@/components/atoms/Segmented';
import { TextArea } from '@/components/atoms/TextArea';
import { BottomBar } from '@/components/bucket/BottomBar';
import { FieldLabel } from '@/components/bucket/FieldLabel';
import { PhotoLoadingThumb } from '@/components/bucket/ItemPhotosField';
import { KIND_ICON } from '@/components/bucket/kindIcons';
import { PlaceField } from '@/components/bucket/PlaceField';
import { RecordDateField } from '@/components/bucket/RecordDateField';
import {
  RECORD_THUMB_SIZE,
  RecordPhotoThumb,
} from '@/components/bucket/RecordPhotoThumb';
import { RATING_LABELS, StarRating } from '@/components/bucket/StarRating';
import { useKeyboardAwareForm } from '@/hooks/useKeyboardHeight';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { findDuplicate } from '@/lib/bucket/duplicate';
import { classifyTitle } from '@/lib/bucket/localDraft';
import {
  deletePhoto,
  pickPhotos,
  showPhotoLoadError,
  showSomePhotosFailed,
} from '@/lib/bucket/photo';
import { recordDates } from '@/lib/bucket/photoDate';
import {
  CATEGORIES_BY_KIND,
  DEFAULT_SETTING,
  KIND_META,
  MAX_RECORD_PHOTOS,
  withRecordPhotos,
  type BucketKind,
  type BucketSetting,
  type CategoryKey,
  type PlaceInfo,
  type RecordPhoto,
} from '@/lib/bucket/types';
import { todayKey } from '@/lib/date';
import { showErrorAlert } from '@/lib/errors';
import { hapticSelect, hapticSuccess } from '@/lib/haptics';
import { trackStep } from '@/lib/steps';
import { cancelNewRecord, noteNewRecord } from '@/lib/storeReview';
import { showToast } from '@/lib/toast';
import { cn } from '@/lib/utils';
import { useBucketStore } from '@/store/useBucketStore';
import { usePlacePickStore } from '@/store/usePlacePickStore';

const KIND_OPTIONS: SegmentedOption<BucketKind>[] = [
  { value: 'place', label: KIND_META.place.label, icon: KIND_ICON.place },
  {
    value: 'activity',
    label: KIND_META.activity.label,
    icon: KIND_ICON.activity,
  },
];

type Sort = { kind: BucketKind; category: CategoryKey; setting: BucketSetting };
const NO_SORT: Sort = {
  kind: 'place',
  category: 'etc',
  setting: DEFAULT_SETTING.etc,
};

/** 바로 기록하기: 버킷리스트에 먼저 담지 않고 바로 일지에 남긴다 (사진은 선택) */
export default function QuickRecordScreen() {
  const items = useBucketStore((s) => s.items);
  const inSpace = useBucketStore((s) => s.spaceId !== null);
  const addDone = useBucketStore((s) => s.addDone);
  const recordDone = useBucketStore((s) => s.recordDone);
  const { keyboardHeight, scrollRef, onScroll, ensureFocusedVisible } =
    useKeyboardAwareForm();

  const [photos, setPhotos] = useState<RecordPhoto[]>([]);
  const [photosLoading, setPhotosLoading] = useState(false);

  // 처음엔 오늘, 사진을 넣으면 찍은 날. 직접 고치면 사진을 더해도 바꾸지 않는다
  const [days, setDays] = useState<(string | null)[]>([]);
  const [picked, setPicked] = useState<{
    date: string;
    startDate: string | null;
  } | null>(null);
  const fromPhotos = useMemo(() => recordDates(days), [days]);
  const dates = picked ?? fromPhotos ?? { date: todayKey(), startDate: null };
  const dateHint = !picked && fromPhotos ? '사진 찍은 날로 채웠어요' : null;

  const [title, setTitle] = useState('');
  const [rating, setRating] = useState(5);
  const [review, setReview] = useState('');
  const [place, setPlace] = useState<PlaceInfo | null>(null);
  const [location, setLocation] = useState('');
  // 제목을 보고 고른 분류. 직접 고르면 그것을 쓴다
  const [chosen, setChosen] = useState<Sort | null>(null);
  const guessed = useMemo(() => classifyTitle(title), [title]);
  const sort = chosen ?? guessed ?? NO_SORT;

  // 버킷리스트에 담아 둔 것이면 새로 만들지 않고 거기에 남긴다 (끌 수 있다)
  const same = useMemo(
    () => findDuplicate(items, { title, place })?.item ?? null,
    [items, title, place]
  );
  const [apart, setApart] = useState(false);
  const linked = apart ? null : same;

  const takePicked = usePlacePickStore((s) => s.take);
  useFocusEffect(
    useCallback(() => {
      const found = takePicked();
      if (!found) return;
      setPlace(found);
      setLocation(found.address);
    }, [takePicked])
  );

  const [saving, setSaving] = useState(false);
  const leave = useLeaveGuard({
    dirty: photos.length > 0 || title.trim() !== '' || review.trim() !== '',
    saving,
    onDiscard: () => photos.forEach((p) => deletePhoto(p.uri)),
  });

  const addPhotos = async () => {
    if (photosLoading) return;
    setPhotosLoading(true);
    try {
      const more = await pickPhotos(MAX_RECORD_PHOTOS - photos.length);
      if (more.uris.length === 0) return;
      setPhotos((prev) => [
        ...prev,
        ...more.uris.map((uri) => ({ uri, path: null })),
      ]);
      setDays((prev) => [...prev, ...more.days]);
      showSomePhotosFailed(more.failed);
    } catch {
      showPhotoLoadError();
    } finally {
      setPhotosLoading(false);
    }
  };

  const removePhotoAt = (index: number) => {
    deletePhoto(photos[index]?.uri);
    setPhotos(photos.filter((_, i) => i !== index));
    // 뺀 사진의 날은 잊는다 (남은 사진으로 날짜를 다시 맞춘다)
    setDays(days.filter((_, i) => i !== index));
  };

  const canSave = title.trim() !== '' && !photosLoading && !saving;
  // 빠르게 두 번 눌러도 한 번만 남긴다
  const busy = useRef(false);
  const save = async () => {
    if (!canSave || busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      const record = {
        ...dates,
        rating,
        review: review.trim(),
        cost: null,
        coverPath: null,
        photoUri: null,
      };
      noteNewRecord();
      if (linked) {
        if (inSpace) await recordDone(linked.id, record, photos);
        else await recordDone(linked.id, withRecordPhotos(record, photos));
      } else {
        await addDone(
          {
            ...sort,
            title: title.trim(),
            location: location.trim(),
            place,
            memo: '',
          },
          record,
          photos
        );
      }
      trackStep('quick_record', linked ? 'linked' : 'new');
      hapticSuccess();
      showToast('일지에 남겼어요');
      leave();
    } catch (e) {
      cancelNewRecord();
      showErrorAlert('저장하지 못했어요', e, save);
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const meta = KIND_META[sort.kind];
  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-background">
      <NavBar title="바로 기록하기" />
      <View className="flex-1" style={{ paddingBottom: keyboardHeight }}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          ref={scrollRef}
          onScroll={onScroll}
          scrollEventThrottle={16}
          contentContainerClassName="gap-6 px-5 pb-8 pt-2"
          keyboardShouldPersistTaps="handled"
        >
          <View>
            <FieldLabel>뭐 했어요?</FieldLabel>
            <TextField
              value={title}
              onChangeText={(next) => {
                setTitle(next.slice(0, 40));
                setApart(false);
              }}
              placeholder="예) 강릉 바다 보고 온 날"
              returnKeyType="done"
              autoFocus
              onFocus={ensureFocusedVisible}
            />
            {same ? (
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: !apart }}
                onPress={() => {
                  hapticSelect();
                  setApart(!apart);
                }}
                className="mt-2 flex-row items-center gap-3 rounded-2xl px-4 py-3 bg-accent active:opacity-70"
              >
                <View className="flex-1 gap-0.5">
                  <Text weight="600" size={14} numberOfLines={1}>
                    {`담아 둔 '${same.title}'에 남기기`}
                  </Text>
                  <Text variant="muted" size={12}>
                    버킷리스트에서 해낸 것으로 바뀌어요
                  </Text>
                </View>
                <View
                  className={cn(
                    'h-6 w-6 items-center justify-center rounded-full',
                    apart
                      ? 'border-[1.5px] border-muted-foreground'
                      : 'bg-primary'
                  )}
                >
                  {apart ? null : (
                    <Icon
                      as={Check}
                      size={14}
                      strokeWidth={3}
                      className="text-primary-foreground"
                    />
                  )}
                </View>
              </Pressable>
            ) : null}
          </View>

          <RecordDateField
            label="언제였어요?"
            date={dates.date}
            startDate={dates.startDate}
            onChangeDate={(date) =>
              setPicked((prev) => ({ ...(prev ?? dates), date }))
            }
            onChangeStart={(startDate) =>
              setPicked((prev) => ({ ...(prev ?? dates), startDate }))
            }
            hint={dateHint}
          />

          <View className="items-center gap-2">
            <StarRating value={rating} onChange={setRating} size={36} />
            <Text weight="600" className="text-primary">
              {RATING_LABELS[rating]}
            </Text>
          </View>

          <View>
            <FieldLabel>사진 (선택)</FieldLabel>
            {/* 넣은 뒤에는 날짜 아래에 알려 준다. 날짜를 직접 골랐으면 안 바뀌니 숨긴다 */}
            {photos.length === 0 && !picked ? (
              <Text variant="muted" size={12} className="-mt-1 mb-2">
                넣으면 날짜를 찍은 날로 맞춰 드려요
              </Text>
            ) : null}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerClassName="gap-2"
            >
              {photos.map((photo, i) => (
                <RecordPhotoThumb
                  key={photo.uri ?? i}
                  photo={photo}
                  cover={false}
                  onRemove={() => removePhotoAt(i)}
                />
              ))}
              {photosLoading ? (
                <PhotoLoadingThumb />
              ) : photos.length < MAX_RECORD_PHOTOS ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="사진 추가하기"
                  onPress={() => void addPhotos()}
                  className="items-center justify-center gap-1 rounded-2xl border border-dashed border-muted active:opacity-70"
                  style={{
                    width: RECORD_THUMB_SIZE,
                    height: RECORD_THUMB_SIZE,
                  }}
                >
                  <Icon
                    as={ImagePlus}
                    size={24}
                    className="text-muted-foreground"
                  />
                  <Text variant="muted" size={12}>
                    {`${photos.length}/${MAX_RECORD_PHOTOS}`}
                  </Text>
                </Pressable>
              ) : null}
            </ScrollView>
          </View>

          <View>
            <FieldLabel>
              {inSpace ? '내 한 줄 소감 (선택)' : '한 줄 후기 (선택)'}
            </FieldLabel>
            <TextArea
              value={review}
              onChangeText={setReview}
              placeholder="그날의 한 줄을 남겨봐요"
              maxLength={200}
              onFocus={ensureFocusedVisible}
            />
          </View>

          {linked ? null : (
            <>
              <View>
                <FieldLabel>
                  {!chosen && guessed
                    ? '카테고리 (자동으로 골랐어요)'
                    : '카테고리'}
                </FieldLabel>
                <Segmented
                  options={KIND_OPTIONS}
                  value={sort.kind}
                  onChange={(kind) => setChosen({ ...NO_SORT, kind })}
                />
                <View className="mt-3 flex-row flex-wrap gap-2">
                  {CATEGORIES_BY_KIND[sort.kind].map((c) => (
                    <Chip
                      key={c.key}
                      category={c.key}
                      label={c.label}
                      selected={sort.category === c.key}
                      onPress={() =>
                        setChosen({
                          kind: sort.kind,
                          category: c.key,
                          setting: DEFAULT_SETTING[c.key],
                        })
                      }
                    />
                  ))}
                </View>
              </View>
              <PlaceField
                label={meta.locationLabel}
                placeholder={meta.locationPlaceholder}
                place={place}
                location={location}
                onChangeLocation={setLocation}
                onSearch={() =>
                  router.push({
                    pathname: '/item/search-place',
                    params: {
                      q: place?.name ?? (location.trim() || title.trim()),
                    },
                  })
                }
                onClear={() => {
                  setPlace(null);
                  setLocation('');
                }}
                onFocus={ensureFocusedVisible}
              />
            </>
          )}
        </ScrollView>
        <BottomBar>
          <Button
            label={
              photosLoading
                ? '사진 받는 중…'
                : saving
                  ? '저장하는 중…'
                  : '일지에 남기기'
            }
            disabled={!canSave}
            onPress={() => void save()}
          />
        </BottomBar>
      </View>
    </SafeAreaView>
  );
}
