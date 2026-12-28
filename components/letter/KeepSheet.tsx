import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/atoms';
import { runOnSheetHide, SheetModal } from '@/components/atoms/SheetModal';
import { SheetPanel } from '@/components/atoms/SheetPanel';
import type { KeepKind } from '@/components/letter/useKeepLetter';
import type { Paper } from '@/lib/anniversary/letter';

/** 편지 간직하기: 긴 이미지나 PDF 고르기 */
export function KeepSheet({
  visible,
  paper,
  onClose,
  onPick,
}: {
  visible: boolean;
  paper: Paper;
  onClose: () => void;
  onPick: (kind: KeepKind) => void;
}) {
  const insets = useSafeAreaInsets();
  const pick = (kind: KeepKind) => {
    onClose();
    runOnSheetHide(() => onPick(kind));
  };
  return (
    <SheetModal visible={visible} onRequestClose={onClose}>
      <View className="flex-1 justify-end">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="닫기"
          onPress={onClose}
          className="absolute inset-0 bg-black/40"
        />
        <SheetPanel onClose={onClose}>
          <View
            className="gap-3 rounded-t-3xl bg-background px-5 pt-7"
            style={{ paddingBottom: insets.bottom + 20 }}
          >
            <View className="gap-1 pb-1">
              <Text weight="600" size={20}>
                편지 간직하기
              </Text>
              <Text variant="muted" size={14}>
                사진과 글이 편지지 모양 그대로 담겨요
              </Text>
            </View>
            <Option
              title="이미지로 저장"
              hint="한 장으로 길게 이어져요"
              onPress={() => pick('image')}
            >
              <Page paper={paper} width={26} height={58} />
            </Option>
            <Option
              title="PDF로 저장"
              hint="A4 쪽으로 나뉘어 인쇄하기 좋아요"
              onPress={() => pick('pdf')}
            >
              <View style={{ width: 46, height: 58 }}>
                <View className="absolute right-0 top-0">
                  <Page paper={paper} width={34} height={46} />
                </View>
                <View className="absolute bottom-0 left-0">
                  <Page paper={paper} width={34} height={46} />
                </View>
              </View>
            </Option>
          </View>
        </SheetPanel>
      </View>
    </SheetModal>
  );
}

function Option({
  title,
  hint,
  onPress,
  children,
}: {
  title: string;
  hint: string;
  onPress: () => void;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className="flex-row items-center gap-4 rounded-2xl border border-border bg-card px-4 py-3.5 active:opacity-70"
    >
      <View className="w-12 items-center">{children}</View>
      <View className="flex-1 gap-0.5">
        <Text weight="600" size={16}>
          {title}
        </Text>
        <Text variant="muted" size={13}>
          {hint}
        </Text>
      </View>
    </Pressable>
  );
}

/** 작은 편지지 그림 */
function Page({
  paper,
  width,
  height,
}: {
  paper: Paper;
  width: number;
  height: number;
}) {
  return (
    <View
      style={{
        width,
        height,
        borderRadius: 4,
        borderWidth: 1,
        borderColor: paper.envelope.line,
        backgroundColor: paper.bg,
        padding: 5,
        gap: 4,
        overflow: 'hidden',
      }}
    >
      {Array.from({ length: Math.floor((height - 8) / 6) }, (_, i) => (
        <View
          key={i}
          style={{ height: 2, backgroundColor: paper.envelope.line }}
        />
      ))}
    </View>
  );
}
