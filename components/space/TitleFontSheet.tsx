import * as Font from 'expo-font';
import { Check } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  Text as RNText,
  ScrollView,
  View,
  type TextStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, Text } from '@/components/atoms';
import { SheetPanel } from '@/components/atoms/SheetPanel';
import {
  fontDef,
  fontFamiliesFor,
  TITLE_FONTS,
  type TitleFont,
} from '@/constants/fonts';
import { loadAllTitleFonts, previewFamily } from '@/hooks/useFontsLoader';
import { showErrorAlert } from '@/lib/errors';
import { ensureFonts, isRemoteFont, missingFontMb } from '@/lib/fontFiles';
import { cn } from '@/lib/utils';

/** 미리보기 문장 (바꾸면 미리보기 글꼴도 다시 만든다: useFontsLoader의 PREVIEW_FILES) */
const SAMPLE = '오늘 뭐 하지? 버킷리스트 123';
const BODY_SAMPLE = '본문: 같이 가고 싶은 곳을 모아요';
/** ! 설명은 이만큼 보이다가 닫힌다 */
const TIP_MS = 5000;

type TitleFontSheetProps = {
  visible: boolean;
  value: TitleFont;
  /** 모든 글씨에 쓰기 */
  everywhere: boolean;
  /** 고른 것에 필요한 글꼴을 받은 뒤에 부른다 */
  onSelect: (font: TitleFont, everywhere: boolean) => void;
  onClose: () => void;
};

/** 글씨체 고르기: 글씨체마다 그 글씨로 쓴 미리보기를 보여준다 */
export function TitleFontSheet({ visible, ...props }: TitleFontSheetProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={props.onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      {visible ? <SheetBody {...props} /> : null}
    </Modal>
  );
}

/** 받침이 있으면 '은', 없으면 '는' */
function topic(word: string) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return `${word}는`;
  return `${word}${code % 28 ? '은' : '는'}`;
}

/** 미리보기 글자 모양: 아직 받지 않은 글꼴이면 미리보기용 작은 글꼴로 */
function sampleStyle(family: string, weight: '400' | '700'): TextStyle {
  if (!family) return { fontWeight: weight };
  return {
    fontFamily:
      isRemoteFont(family) && !Font.isLoaded(family)
        ? previewFamily(family)
        : family,
  };
}

function SheetBody({
  value,
  everywhere,
  onSelect,
  onClose,
}: Omit<TitleFontSheetProps, 'visible'>) {
  const insets = useSafeAreaInsets();
  // 미리보기용으로 글씨체를 모두 불러온다 (앱에 들어 있는 파일이라 금방 끝난다)
  const [ready, setReady] = useState(false);
  // 고른 글씨체를 받는 중
  const [busy, setBusy] = useState<TitleFont | null>(null);
  // ! 설명을 열어 둔 글씨체
  const [tipFor, setTipFor] = useState<TitleFont | null>(null);
  const tipTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    let cancelled = false;
    loadAllTitleFonts()
      .catch(() => {})
      .finally(() => !cancelled && setReady(true));
    return () => {
      cancelled = true;
      clearTimeout(tipTimer.current);
    };
  }, []);

  const showTip = (font: TitleFont) => {
    clearTimeout(tipTimer.current);
    setTipFor((now) => (now === font ? null : font));
    tipTimer.current = setTimeout(() => setTipFor(null), TIP_MS);
  };

  /** 필요한 글꼴을 받고 나서 고른다. 못 받으면 그대로 둔다 */
  const choose = async (font: TitleFont, all: boolean) => {
    if (busy) return;
    if (font === value && all === everywhere) {
      onClose();
      return;
    }
    setTipFor(null);
    const families = fontFamiliesFor(font, all);
    if (missingFontMb(families) > 0) {
      setBusy(font);
      try {
        await ensureFonts(families);
      } catch (e) {
        setBusy(null);
        showErrorAlert('글씨체를 받지 못했어요', e, () => choose(font, all));
        return;
      }
      setBusy(null);
    }
    onClose();
    onSelect(font, all);
  };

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
          <View className="mb-3 h-1 w-10 self-center rounded-full bg-border" />
          <View className="gap-0.5 px-5 pb-3">
            <Text weight="700" size={18}>
              글씨체
            </Text>
            <Text variant="muted" size={12}>
              앱을 다시 켜면 바뀌어요
            </Text>
          </View>
          {ready ? (
            <ScrollView contentContainerClassName="gap-2 px-3 pb-2">
              {(Object.keys(TITLE_FONTS) as TitleFont[]).map((font) => {
                const meta = fontDef(font);
                const selected = font === value;
                const bodyFamily = meta.system
                  ? ''
                  : meta.single
                    ? meta.family
                    : (meta.regular ?? meta.family);
                return (
                  <Pressable
                    key={font}
                    accessibilityRole="button"
                    accessibilityLabel={`${meta.label}, ${meta.hint}${meta.single ? ', 굵기 1가지' : ''}`}
                    accessibilityState={{ selected, busy: busy === font }}
                    onPress={() => void choose(font, everywhere)}
                    className={cn(
                      'flex-row items-center gap-3 rounded-2xl border px-4 py-3 active:opacity-70',
                      selected ? 'border-primary' : 'border-border'
                    )}
                  >
                    <View className="flex-1 gap-1">
                      <View className="flex-row flex-wrap items-center gap-1.5">
                        <Text variant="muted" size={12}>
                          {meta.label} · {meta.hint}
                        </Text>
                        {meta.single ? (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`${meta.label} 굵기 설명`}
                            hitSlop={8}
                            onPress={() => showTip(font)}
                            className="flex-row items-center gap-1 active:opacity-60"
                          >
                            <View className="h-4 w-4 items-center justify-center rounded-full bg-[#FF9F0A]">
                              <Text
                                weight="800"
                                size={10}
                                className="text-white"
                              >
                                !
                              </Text>
                            </View>
                            <Text variant="muted" size={11}>
                              굵기 1가지
                            </Text>
                          </Pressable>
                        ) : null}
                        {meta.isNew ? (
                          <View className="rounded-full px-1.5 bg-accent">
                            <Text
                              weight="700"
                              size={10}
                              className="text-primary"
                            >
                              NEW
                            </Text>
                          </View>
                        ) : null}
                        {busy === font ? (
                          <Text variant="muted" size={11}>
                            {`받는 중… 약 ${Math.ceil(missingFontMb(fontFamiliesFor(font, everywhere)))}MB`}
                          </Text>
                        ) : null}
                      </View>
                      {tipFor === font ? (
                        <View
                          accessibilityLiveRegion="polite"
                          className="rounded-xl px-3 py-2 bg-foreground"
                        >
                          <Text size={12} className="text-background">
                            {`${topic(meta.label)} 굵기가 한 가지라, '모든 글씨에 쓰기'를 켜면 굵은 글씨와 보통 글씨가 똑같아 보여요`}
                          </Text>
                        </View>
                      ) : null}
                      <RNText
                        numberOfLines={1}
                        className="text-foreground"
                        style={[
                          sampleStyle(meta.family, '700'),
                          { fontSize: 20 },
                        ]}
                      >
                        {SAMPLE}
                      </RNText>
                      <RNText
                        numberOfLines={1}
                        className="text-muted-foreground"
                        style={[
                          sampleStyle(bodyFamily, '400'),
                          { fontSize: 13 },
                        ]}
                      >
                        {BODY_SAMPLE}
                      </RNText>
                    </View>
                    {busy === font ? (
                      <ActivityIndicator />
                    ) : selected ? (
                      <Icon as={Check} size={20} className="text-primary" />
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : (
            <View className="h-40 items-center justify-center">
              <ActivityIndicator />
            </View>
          )}
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: everywhere }}
            onPress={() => void choose(value, !everywhere)}
            className="mx-3 mt-2 flex-row items-start gap-3 rounded-2xl border border-border px-4 py-3 active:opacity-70"
          >
            <View
              className={cn(
                'mt-0.5 h-[22px] w-[22px] items-center justify-center rounded-[7px]',
                everywhere ? 'bg-primary' : 'border-2 border-border'
              )}
            >
              {everywhere ? (
                <Icon
                  as={Check}
                  size={14}
                  className="text-primary-foreground"
                />
              ) : null}
            </View>
            <View className="flex-1 gap-0.5">
              <Text weight="600" size={15}>
                모든 글씨에 쓰기
              </Text>
              <Text variant="muted" size={12}>
                꺼 두면 제목·버튼만 바뀌고, 날짜·설명 같은 작은 글씨는 읽기 편한
                기본 글씨로 남아요
              </Text>
            </View>
          </Pressable>
        </View>
      </SheetPanel>
    </View>
  );
}
