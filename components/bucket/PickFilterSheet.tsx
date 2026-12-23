import { useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppSwitch, Segmented, StepSlider, Text } from '@/components/atoms';
import type { MyPosition } from '@/hooks/useMyPosition';
import { DISTANCE_STEPS } from '@/lib/bucket/distance';
import type { BucketSetting } from '@/lib/bucket/types';

import { StarRating } from './StarRating';
import { SheetPanel } from '@/components/atoms/SheetPanel';

/** 뽑기 조건 */
export type PickFilter = {
  setting: 'all' | BucketSetting;
  /** 이미 해본 것도 뽑기 */
  includeDone: boolean;
  /** 해본 것은 이 별점 이상만 (1이면 전체) */
  minRating: number;
  /** 비 오는 곳의 실외도 뽑기 */
  includeOutdoor: boolean;
  /** 내 위치에서 이 거리(km) 안만. null이면 전체 */
  maxKm: number | null;
  /** 거리를 고를 때 장소를 안 정한 것도 뽑기 */
  includeNoPlace: boolean;
};

export const maxKmLabel = (maxKm: number | null) =>
  maxKm === null ? '전체' : `${maxKm}km 안`;

/** 기본값과 다른 조건 수 (필터 버튼 배지) */
export function activePickFilterCount(f: PickFilter) {
  return (
    (f.setting !== 'all' ? 1 : 0) +
    (f.includeDone ? 1 : 0) +
    (f.includeOutdoor ? 1 : 0) +
    (f.maxKm !== null ? 1 : 0)
  );
}

/** 켜진 조건을 한 줄로 ("실내 · 해본 것도 (4점 이상)") */
export function pickFilterSummary(f: PickFilter) {
  const parts: string[] = [];
  if (f.maxKm !== null) {
    parts.push(
      f.includeNoPlace
        ? maxKmLabel(f.maxKm)
        : `${maxKmLabel(f.maxKm)} (장소 있는 것만)`
    );
  }
  if (f.setting !== 'all')
    parts.push(f.setting === 'indoor' ? '실내만' : '실외만');
  if (f.includeDone) {
    parts.push(
      f.minRating > 1 ? `해본 것도 (${f.minRating}점 이상)` : '해본 것도'
    );
  }
  if (f.includeOutdoor) parts.push('비 와도 실외');
  return parts.join(' · ');
}

const SETTING_OPTIONS: { value: PickFilter['setting']; label: string }[] = [
  { value: 'all', label: '전체' },
  { value: 'indoor', label: '실내' },
  { value: 'outdoor', label: '실외' },
];

const DEFAULT: PickFilter = {
  setting: 'all',
  includeDone: false,
  minRating: 1,
  includeOutdoor: false,
  maxKm: null,
  includeNoPlace: true,
};

type PickFilterSheetProps = {
  visible: boolean;
  value: PickFilter;
  /** 오늘 비 때문에 뺄 실외가 있을 때만 '비 와도 실외 포함'을 보여준다 */
  rainMatters: boolean;
  /** 거리를 잴 내 위치 */
  position: MyPosition;
  /** 위치 권한을 묻고 내 위치를 찾는다 */
  onLocate: () => void;
  /** 이 조건이면 몇 개 중에서 뽑는지 */
  countOf: (filter: PickFilter) => number;
  /** 장소를 안 정해서 거리를 못 재는 항목 수 */
  noPlaceCount: number;
  onApply: (next: PickFilter) => void;
  onClose: () => void;
};

/** 뽑기 필터 시트. '적용하기'를 눌러야 반영된다 */
export function PickFilterSheet(props: PickFilterSheetProps) {
  return (
    <Modal
      visible={props.visible}
      transparent
      animationType="fade"
      onRequestClose={props.onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      {/* 열 때마다 지금 조건에서 다시 시작하려고 열려 있을 때만 그린다 */}
      {props.visible ? <SheetBody {...props} /> : null}
    </Modal>
  );
}

function SheetBody({
  value,
  rainMatters,
  position,
  onLocate,
  countOf,
  noPlaceCount,
  onApply,
  onClose,
}: PickFilterSheetProps) {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<PickFilter>(value);
  const patch = (next: Partial<PickFilter>) =>
    setDraft((d) => ({ ...d, ...next }));
  const count = countOf(draft);

  return (
    <View className="flex-1 justify-end">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="닫기"
        onPress={onClose}
        className="absolute inset-0 bg-black/40"
      />
      <SheetPanel onClose={onClose} handleOnly style={{ maxHeight: '85%' }}>
        <View
          className="shrink rounded-t-3xl bg-background pt-3"
          style={{ paddingBottom: insets.bottom + 12 }}
        >
          <View className="mb-2 h-1 w-10 self-center rounded-full bg-border" />
          <Text weight="700" size={18} className="px-5 pb-2">
            뽑기 조건
          </Text>
          <ScrollView contentContainerClassName="gap-6 px-5 pb-4 pt-2">
            <View className="gap-3">
              <Text weight="600" size={14} className="text-muted-foreground">
                실내 · 실외
              </Text>
              <Segmented
                options={SETTING_OPTIONS}
                value={draft.setting}
                onChange={(setting) => patch({ setting })}
              />
            </View>

            <View className="gap-1">
              <View className="flex-row items-center justify-between">
                <Text weight="600" size={14} className="text-muted-foreground">
                  거리
                </Text>
                {/* 글이 바뀔 때 폭이 예전 그대로라 잘리지 않게 남는 자리를 다 쓴다 */}
                <Text
                  weight="700"
                  size={15}
                  className="flex-1 text-right text-primary"
                >
                  {maxKmLabel(draft.maxKm)}
                </Text>
              </View>
              <StepSlider
                count={DISTANCE_STEPS.length}
                value={DISTANCE_STEPS.indexOf(draft.maxKm)}
                onChange={(i) => patch({ maxKm: DISTANCE_STEPS[i] })}
                accessibilityLabel="내 위치에서 거리"
                valueText={maxKmLabel(draft.maxKm)}
                disabled={!position.here}
              />
              {position.here ? (
                <View className="flex-row justify-between px-1">
                  <Text variant="muted" size={12}>
                    1km
                  </Text>
                  <Text variant="muted" size={12}>
                    전체
                  </Text>
                </View>
              ) : (
                <LocationNotice position={position} onLocate={onLocate} />
              )}
              {position.here && draft.maxKm !== null && noPlaceCount > 0 ? (
                <View className="mt-3">
                  <SwitchRow
                    title="장소 없는 것도 포함"
                    description={`장소를 안 정해서 거리를 모르는 것 ${noPlaceCount}개`}
                    value={draft.includeNoPlace}
                    onChange={(includeNoPlace) => patch({ includeNoPlace })}
                  />
                </View>
              ) : null}
            </View>

            <View className="gap-3">
              <SwitchRow
                title="이미 해본 것도 포함"
                description="함께한 것 중에서도 다시 뽑아요"
                value={draft.includeDone}
                onChange={(includeDone) => patch({ includeDone })}
              />
              {draft.includeDone ? (
                <View className="flex-row items-center justify-between">
                  <Text size={13} className="text-muted-foreground">
                    최소 별점
                  </Text>
                  <StarRating
                    value={draft.minRating}
                    onChange={(minRating) => patch({ minRating })}
                    size={22}
                  />
                </View>
              ) : null}
            </View>

            {rainMatters ? (
              <SwitchRow
                title="비 와도 실외 포함"
                description="오늘 비 오는 곳의 실외 항목도 뽑아요"
                value={draft.includeOutdoor}
                onChange={(includeOutdoor) => patch({ includeOutdoor })}
              />
            ) : null}
          </ScrollView>

          <View className="flex-row gap-2 border-t border-border px-5 pt-3">
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                setDraft({ ...DEFAULT, minRating: draft.minRating })
              }
              className="h-12 items-center justify-center rounded-xl px-5 bg-accent active:opacity-70"
            >
              <Text weight="600" size={15} className="text-muted-foreground">
                초기화
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                onApply(draft);
                onClose();
              }}
              className="h-12 flex-1 items-center justify-center rounded-xl bg-primary active:opacity-70"
            >
              <Text weight="600" size={15} className="text-primary-foreground">
                {`적용하기 · ${count}개`}
              </Text>
            </Pressable>
          </View>
        </View>
      </SheetPanel>
    </View>
  );
}

/** 내 위치를 아직 모를 때 조절바 아래: 왜 필요한지와 켜는 버튼 */
function LocationNotice({
  position,
  onLocate,
}: {
  position: MyPosition;
  onLocate: () => void;
}) {
  const { status } = position;
  if (status === 'loading' || status === 'idle') {
    return (
      <Text variant="muted" size={12}>
        내 위치를 찾고 있어요…
      </Text>
    );
  }
  const [message, label] =
    status === 'denied'
      ? ['위치 권한이 없어요', '설정 열기']
      : status === 'error'
        ? ['내 위치를 찾지 못했어요', '다시 시도']
        : ['가까운 것만 뽑으려면 위치가 필요해요', '위치 켜기'];
  return (
    <View className="flex-row items-center justify-between gap-3">
      <Text variant="muted" size={12} className="shrink">
        {message}
      </Text>
      <Pressable
        accessibilityRole="button"
        hitSlop={8}
        onPress={() =>
          status === 'denied' ? void Linking.openSettings() : onLocate()
        }
        className="active:opacity-60"
      >
        <Text weight="600" size={13} className="text-primary">
          {label}
        </Text>
      </Pressable>
    </View>
  );
}

function SwitchRow({
  title,
  description,
  value,
  onChange,
}: {
  title: string;
  description: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <View className="flex-row items-center gap-3">
      <View className="flex-1 gap-0.5">
        <Text weight="600" size={15}>
          {title}
        </Text>
        <Text variant="muted" size={12}>
          {description}
        </Text>
      </View>
      <AppSwitch
        accessibilityLabel={title}
        value={value}
        onValueChange={onChange}
      />
    </View>
  );
}
