import { Plus } from 'lucide-react-native';
import { FlatList, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, Text } from '@/components/atoms';
import { SheetModal } from '@/components/atoms/SheetModal';
import { SheetPanel } from '@/components/atoms/SheetPanel';
import { ItemIcon } from '@/components/bucket/ItemIcon';
import type { BucketItem } from '@/lib/bucket/types';
import { weekendMeta } from '@/lib/bucket/weekend';

type AddOwnSheetProps = {
  visible: boolean;
  /** 아직 후보에 없는 것 */
  items: BucketItem[];
  /** 함께 고르는 사람에게도 보이는지 */
  shared: boolean;
  onAdd: (item: BucketItem) => void;
  onClose: () => void;
};

/** 목록에서 골라 넣기: 담아 둔 것 하나를 주말 후보에 더한다 */
export function AddOwnSheet({ visible, onClose, ...rest }: AddOwnSheetProps) {
  return (
    <SheetModal visible={visible} onRequestClose={onClose}>
      <AddOwnPanel onClose={onClose} {...rest} />
    </SheetModal>
  );
}

function AddOwnPanel({
  items,
  shared,
  onAdd,
  onClose,
}: Omit<AddOwnSheetProps, 'visible'>) {
  const insets = useSafeAreaInsets();
  return (
    <View className="flex-1 justify-end">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="닫기"
        onPress={onClose}
        className="absolute inset-0 bg-black/40"
      />
      <SheetPanel onClose={onClose} handleOnly style={{ maxHeight: '75%' }}>
        <View className="shrink rounded-t-3xl bg-background px-5 pt-8">
          <View className="gap-1 pb-3">
            <Text weight="700" size={20}>
              무엇을 넣을까요?
            </Text>
            <Text variant="muted" size={13}>
              {shared
                ? '넣으면 같이 고르는 사람에게도 보여요'
                : '넣은 것 중에서도 고를 수 있어요'}
            </Text>
          </View>
          <FlatList
            data={items}
            keyExtractor={(it) => it.id}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${item.title} 넣기`}
                onPress={() => onAdd(item)}
                className="flex-row items-center gap-3 py-2.5 active:opacity-60"
              >
                <ItemIcon item={item} size={40} bare />
                <View className="flex-1 gap-0.5">
                  <Text weight="600" size={15} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text variant="muted" size={12} numberOfLines={1}>
                    {weekendMeta(item)}
                  </Text>
                </View>
                <Icon as={Plus} size={18} className="text-muted-foreground" />
              </Pressable>
            )}
          />
        </View>
      </SheetPanel>
    </View>
  );
}
