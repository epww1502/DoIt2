import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PinField } from '@/components/admin/PinField';
import { Button, NavBar, Text, TextField } from '@/components/atoms';
import { BottomBar } from '@/components/bucket/BottomBar';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';
import { ADMIN_PIN_LENGTH, pinFailureMessage } from '@/lib/admin';
import { showAlert } from '@/lib/dialog';
import { AdminPinError } from '@/lib/supabase/account';
import { useBucketStore } from '@/store/useBucketStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useSpaceStore } from '@/store/useSpaceStore';

/** 계정 코드 글자 수 (대시 빼고) */
const CODE_LENGTH = 12;

/** 입력한 글자를 XXXX-XXXX-XXXX 모양으로 */
function formatCode(text: string) {
  const raw = text
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, CODE_LENGTH);
  return raw.match(/.{1,4}/g)?.join('-') ?? '';
}

/** 이 폰에 저장한 코드가 지금 계정 것이 아니면(로그아웃된 관리자 계정) 그 코드를 채워 둔다 */
function savedCode() {
  const saved = useSettingsStore.getState().accountCode;
  return saved && saved.userId !== useSpaceStore.getState().userId
    ? formatCode(saved.code)
    : '';
}

/** 다른 폰에서 쓰던 계정을 계정 코드로 불러오기. 관리자 계정이면 코드 다음에 PIN을 묻는다 */
export default function RestoreAccountScreen() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const restoreAccount = useSpaceStore((s) => s.restoreAccount);
  const keyboardHeight = useKeyboardHeight();
  const [code, setCode] = useState(savedCode);
  /** null이면 코드를 넣는 중, 아니면 관리자 PIN을 넣는 중 */
  const [pin, setPin] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const askingPin = pin !== null;
  const ready = askingPin
    ? pin.length === ADMIN_PIN_LENGTH
    : code.replace(/-/g, '').length === CODE_LENGTH;

  /** 시작 화면에서 왔으면 맨 아래에 홈 대신 시작 화면이 깔려 있어서, 홈으로 바꿔 준다 */
  const goHome = () => {
    // 불러온 계정이 비어 있어도 처음 온 사람으로 보고 시작 화면에 다시 보내지 않게
    useSettingsStore.getState().setWelcomed(true);
    router.dismissAll();
    if (from === 'welcome') router.replace('/');
  };

  const restore = async () => {
    setBusy(true);
    setError(null);
    try {
      await restoreAccount(code, pin ?? undefined);
      useSettingsStore.getState().setAllSpaces(false);
      if (useSpaceStore.getState().status === 'error') {
        // 계정은 불러왔지만 공간 목록을 아직 못 받았다
        await useBucketStore.getState().switchSpace(null);
        goHome();
        showAlert(
          '계정을 불러왔어요',
          '공간 목록은 아직 받지 못했어요. 인터넷이 연결되면 저절로 다시 받아요. 설정의 공간 카드에서 다시 시도할 수도 있어요.'
        );
        return;
      }
      // 불러온 계정의 첫 공간으로 (없으면 '나만 보기')
      const first = useSpaceStore.getState().spaces[0];
      await useBucketStore
        .getState()
        .switchSpace(first?.id ?? null)
        .catch(() => {});
      goHome();
      showAlert(
        '계정을 불러왔어요',
        first ? `'${first.name}' 공간으로 돌아왔어요.` : undefined
      );
    } catch (e) {
      if (e instanceof AdminPinError) {
        setPin('');
        setError(e.result && pinFailureMessage(e.result));
        return;
      }
      setError(e instanceof Error ? e.message : '문제가 생겼어요.');
    } finally {
      setBusy(false);
    }
  };

  const confirm = () =>
    showAlert(
      '이 계정으로 바꿀까요?',
      '지금 이 폰의 계정에서 빠져나와요. 지금 계정으로 돌아오려면 지금 계정의 계정 코드가 필요해요.',
      [
        { text: '취소', style: 'cancel' },
        { text: '불러오기', onPress: () => void restore() },
      ]
    );

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-background">
      <NavBar
        title={askingPin ? '관리자 확인' : '계정 불러오기'}
        onBack={
          askingPin
            ? () => {
                setPin(null);
                setError(null);
              }
            : undefined
        }
      />
      <View className="flex-1" style={{ paddingBottom: keyboardHeight }}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerClassName="gap-4 px-5 pb-8 pt-6"
          keyboardShouldPersistTaps="handled"
        >
          <Text weight="700" size={20} className="text-center">
            {askingPin ? '관리자 PIN을 넣어주세요' : '계정 코드를 넣어주세요'}
          </Text>
          <Text variant="muted" size={13} className="text-center">
            {askingPin
              ? '관리자 계정이라 한 번 더 확인해요'
              : '쓰던 폰의 설정 > 내 프로필에서 만든 코드예요'}
          </Text>
          {askingPin ? (
            <PinField label="PIN" value={pin} onChangeText={setPin} autoFocus />
          ) : (
            <TextField
              value={code}
              onChangeText={(t) => setCode(formatCode(t))}
              placeholder="XXXX-XXXX-XXXX"
              autoCapitalize="characters"
              autoCorrect={false}
              autoFocus
              maxLength={CODE_LENGTH + 2}
            />
          )}
          {error ? (
            <Text size={13} className="text-destructive">
              {error}
            </Text>
          ) : null}
        </ScrollView>
        <BottomBar>
          <Button
            label={busy ? '불러오는 중…' : '불러오기'}
            disabled={busy || !ready}
            onPress={askingPin ? () => void restore() : confirm}
          />
        </BottomBar>
      </View>
    </SafeAreaView>
  );
}
