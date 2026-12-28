import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/atoms';
import { SheetModal } from '@/components/atoms/SheetModal';
import { SheetPanel } from '@/components/atoms/SheetPanel';
import { useShowLocal } from '@/hooks/useShowLocal';
import { useSpaceStore } from '@/store/useSpaceStore';

import { PERSONAL, SpaceRow } from './SpaceSwitcher';

/** 전체 보기에서 새로 담을 때: 어느 공간에 담을지 먼저 고른다 */
export function AddToSheet({
  visible,
  onClose,
  onPick,
}: {
  visible: boolean;
  onClose: () => void;
  onPick: (spaceId: string | null) => void;
}) {
  const insets = useSafeAreaInsets();
  const spaces = useSpaceStore((s) => s.spaces);
  const showLocal = useShowLocal();
  return (
    <SheetModal visible={visible} onRequestClose={onClose}>
      <View className="flex-1 justify-end">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="닫기"
          onPress={onClose}
          className="absolute inset-0 bg-black/40"
        />
        <SheetPanel onClose={onClose} handleOnly style={{ maxHeight: '75%' }}>
          <View
            className="shrink gap-3 rounded-t-3xl bg-background pt-7"
            style={{ paddingBottom: insets.bottom + 12 }}
          >
            <Text weight="700" size={18} className="px-5">
              어디에 담을까요?
            </Text>
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerClassName="gap-1 px-3"
            >
              {spaces.map((s) => (
                <SpaceRow
                  key={s.id}
                  emoji={s.emoji}
                  imagePath={s.image_path}
                  name={s.name}
                  detail={
                    s.is_personal
                      ? '개인 공간'
                      : s.memberCount <= 1
                        ? '아직 나만 있어요'
                        : `${s.memberCount}명이 같이 봐요`
                  }
                  selected={false}
                  onPress={() => onPick(s.id)}
                />
              ))}
              {showLocal ? (
                <SpaceRow
                  emoji={PERSONAL.emoji}
                  name={PERSONAL.name}
                  detail="서버에 연결되면 저절로 저장돼요"
                  selected={false}
                  onPress={() => onPick(null)}
                />
              ) : null}
            </ScrollView>
          </View>
        </SheetPanel>
      </View>
    </SheetModal>
  );
}
