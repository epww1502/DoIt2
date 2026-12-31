import { Stack, ThemeProvider, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { vars } from 'nativewind';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useMemo } from 'react';
import { View } from 'react-native';
import 'react-native-reanimated';
import '../global.css';
import '@/lib/date';

import { ErrorState } from '@/components/atoms';
import { DialogHost } from '@/components/atoms/DialogHost';
import { ToastHost } from '@/components/atoms/ToastHost';
import { ConnectionSync } from '@/components/sync/ConnectionSync';
import { InboxSync } from '@/components/sync/InboxSync';
import { MemoryShareSync } from '@/components/sync/MemoryShareSync';
import { QuickActionsSync } from '@/components/sync/QuickActionsSync';
import { ShareInSync } from '@/components/sync/ShareInSync';
import { WelcomeGate } from '@/components/sync/WelcomeGate';
import { WidgetSync } from '@/components/sync/WidgetSync';
import { OfflineBanner } from '@/components/sync/OfflineBanner';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NextYearHost } from '@/components/anniversary/NextYearHost';
import { WantAskHost } from '@/components/bucket/WantAskHost';
import { UpdateReadyBanner } from '@/components/sync/UpdateReadyBanner';
import { PushSync } from '@/components/sync/PushSync';
import { AnniversarySync } from '@/components/sync/AnniversarySync';
import { ReminderSync } from '@/components/sync/ReminderSync';
import { SpaceSync } from '@/components/sync/SpaceSync';
import { LocalUpload } from '@/components/sync/LocalUpload';
import { IconCleanupNotice } from '@/components/sync/IconCleanupNotice';
import { SeasonNotice } from '@/components/sync/SeasonNotice';
import { AnniversaryCelebration } from '@/components/sync/AnniversaryCelebration';
import { StoreUpdateNotice } from '@/components/sync/StoreUpdateNotice';
import { PolicyNotice } from '@/components/sync/PolicyNotice';
import { WelcomeBackNotice } from '@/components/sync/WelcomeBackNotice';
import { VersionGate } from '@/components/sync/VersionGate';
import { hexToRgbTriple } from '@/constants/palettes';
import { NAV_THEME } from '@/constants/theme';
import { onPrimary, primaryText, surfaceVars } from '@/constants/themeSurface';
import { ThemeModeProvider, useThemeMode } from '@/contexts/ThemeModeContext';
import { useFontsLoader } from '@/hooks/useFontsLoader';
import { useStartupUpdate } from '@/hooks/useStartupUpdate';
import { useSurface } from '@/hooks/useSurface';
import { installCrashReporter, reportError } from '@/lib/errorReport';
import { useBucketStoreHydrated } from '@/store/useBucketStore';
import { usePrimaryColor } from '@/store/useSettingsStore';

// 처리되지 않은 오류도 서버에 남긴다 (앱을 켤 때 한 번)
installCrashReporter();

/** 화면을 그리다 터지면 앱이 꺼지는 대신 다시 시도 화면을 보여주고 기록을 남긴다 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    void SplashScreen.hideAsync();
    void reportError('screen', error);
  }, [error]);
  return (
    <View className="flex-1 bg-background">
      <ErrorState
        error={error}
        title="화면을 보여주지 못했어요"
        description="잠시 후 다시 시도해주세요."
        onRetry={() => void retry()}
      />
    </View>
  );
}

export default function RootLayout() {
  return (
    <ThemeModeProvider>
      <RootLayoutInner />
    </ThemeModeProvider>
  );
}

function RootLayoutInner() {
  const { fontsLoaded, fontError } = useFontsLoader();
  const { colorScheme } = useThemeMode();
  const hydrated = useBucketStoreHydrated();
  const primary = usePrimaryColor();
  // 켤 때 스플래시 동안 새 업데이트를 받아 바로 적용한다
  const updateChecked = useStartupUpdate();
  const ready =
    (fontsLoaded || Boolean(fontError)) && hydrated && updateChecked;
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);
  // 설정에서 고른 테마색을 CSS 변수로 깔아서 bg-primary·text-primary 등이 모두 따라 바뀌게 한다.
  // 배경·카드·테두리도 테마색을 살짝 섞은 색이라 같이 바뀐다
  const surface = useSurface();
  const themeVars = useMemo(
    () =>
      vars({
        '--color-primary': hexToRgbTriple(primary),
        '--color-primary-text': hexToRgbTriple(
          primaryText(primary, colorScheme === 'dark' ? 'dark' : 'light')
        ),
        '--color-on-primary': hexToRgbTriple(onPrimary(primary)),
        ...surfaceVars(surface),
      }),
    [primary, surface, colorScheme]
  );
  const navTheme = useMemo(() => {
    const base = NAV_THEME[colorScheme ?? 'light'];
    return {
      ...base,
      colors: {
        ...base.colors,
        background: surface.background,
        card: surface.card,
        border: surface.border,
      },
    };
  }, [colorScheme, surface]);

  if (!ready) return null;

  return (
    <ThemeProvider value={navTheme}>
      {/* 로그인·공간 확인·실시간 동기화 (화면 없음) */}
      <SpaceSync />
      {/* 오프라인이면 다시 연결을 시도하고, 연결되면 밀린 변경을 올린다 (화면 없음) */}
      <ConnectionSync />
      {/* 알림 등록·알림 눌러 열기 (화면 없음) */}
      <PushSync />
      {/* 목표 날짜·주말 추천·기념일 알림을 폰 안에서 예약 (화면 없음) */}
      <ReminderSync />
      {/* 기념일을 받아 둔다: 화면을 안 열어도 알림이 걸리게 (화면 없음) */}
      <AnniversarySync />
      {/* 알림센터: 같은 공간 소식 받기 (화면 없음) */}
      <InboxSync />
      {/* 기간이 지난 웹 공유 링크의 사진 지우기 (화면 없음) */}
      <MemoryShareSync />
      {/* 처음 켠 사람을 시작 화면으로 보낸다 (화면 없음) */}
      <WelcomeGate />
      {/* 홈 화면 위젯의 내용을 고쳐 둔다 (화면 없음, 새 빌드의 아이폰부터) */}
      <WidgetSync />
      {/* 다른 앱에서 공유로 넘어온 것을 담기 화면으로 (화면 없음, 새 빌드부터) */}
      <ShareInSync />
      {/* 앱 아이콘 꾹 누르기 바로가기 (화면 없음, 새 빌드부터) */}
      <QuickActionsSync />
      {/* 개인정보처리방침이 바뀐 것을 한 번 알린다 */}
      <PolicyNotice />
      {/* '나만 보기'에 담은 것을 서버의 개인 공간으로 저절로 옮긴다 (화면 없음) */}
      <LocalUpload />
      {/* 옛 버전에서 앱 아이콘이 여러 개로 늘어난 사람에게 한 번 알린다 (안드로이드, 새 빌드부터) */}
      <IconCleanupNotice />
      {/* 크리스마스 추천이 있다는 것을 한 번 알린다 (12월 21~25일). 위의 두 안내보다 뒤 */}
      <SeasonNotice />
      {/* 화면 없이: 큰 기념일 날 처음 열면 축하 화면을 한 번 (다른 안내가 끝난 뒤) */}
      <AnniversaryCelebration />
      <View className="flex-1 bg-background" style={themeVars}>
        {/* 오프라인 안내 띠: 화면 위를 차지해서 아래 화면을 밀어 내린다 */}
        <OfflineBanner />
        {/* 화면들이 useSafeAreaInsets()로 위 여백을 줄 때, 오프라인 띠가 있으면 겹치는 만큼만 받게 한 번 더 잰다 */}
        <SafeAreaProvider style={{ flex: 1 }}>
          <Stack
            screenOptions={{
              headerShown: false,
              animation: 'slide_from_right',
            }}
          >
            <Stack.Screen name="(tabs)" />
            <Stack.Screen
              name="welcome"
              options={{ animation: 'fade', gestureEnabled: false }}
            />
            <Stack.Screen
              name="item/new"
              options={{ animation: 'slide_from_bottom' }}
            />
            <Stack.Screen
              name="record/new"
              options={{ animation: 'slide_from_bottom' }}
            />
            <Stack.Screen
              name="record/[id]"
              options={{ animation: 'slide_from_bottom' }}
            />
            <Stack.Screen
              name="item/search-place"
              options={{ animation: 'slide_from_bottom' }}
            />
            <Stack.Screen
              name="item/shared"
              options={{ animation: 'slide_from_bottom' }}
            />
            <Stack.Screen
              name="item/import"
              options={{ animation: 'slide_from_bottom' }}
            />
            <Stack.Screen
              name="item/ai"
              options={{ animation: 'slide_from_bottom' }}
            />
            <Stack.Screen
              name="item/redo"
              options={{ animation: 'slide_from_bottom' }}
            />
            <Stack.Screen name="anniversary/index" />
            <Stack.Screen name="anniversary/new" />
            <Stack.Screen name="anniversary/edit" />
            <Stack.Screen
              name="anniversary/plan"
              options={{ animation: 'slide_from_bottom' }}
            />
            <Stack.Screen name="anniversary/share" />
            <Stack.Screen name="anniversary/letters" />
            <Stack.Screen name="anniversary/letter-write" />
            <Stack.Screen
              name="anniversary/letter"
              options={{ animation: 'fade' }}
            />
            <Stack.Screen
              name="anniversary/celebrate"
              options={{ animation: 'fade', gestureEnabled: false }}
            />
            <Stack.Screen name="space/index" />
            <Stack.Screen name="space/profile" />
            <Stack.Screen name="space/list" />
            <Stack.Screen name="done/map" />
            <Stack.Screen name="done/region" />
            <Stack.Screen name="done/stats" />
            <Stack.Screen name="done/year" />
            <Stack.Screen name="done/year-book" />
            <Stack.Screen name="done/share-web" />
            <Stack.Screen name="done/photos" />
            <Stack.Screen
              name="share/[id]"
              options={{ animation: 'slide_from_bottom' }}
            />
            <Stack.Screen
              name="photo"
              options={{ presentation: 'fullScreenModal', animation: 'fade' }}
            />
            <Stack.Screen name="profile" />
            <Stack.Screen name="notifications" />
            <Stack.Screen name="app-icon" />
            <Stack.Screen name="trash" />
            <Stack.Screen name="account/restore" />
            <Stack.Screen
              name="space/new"
              options={{ animation: 'slide_from_bottom' }}
            />
            <Stack.Screen
              name="space/join"
              options={{ animation: 'slide_from_bottom' }}
            />
            <Stack.Screen
              name="import/goit"
              options={{ animation: 'slide_from_bottom' }}
            />
          </Stack>
        </SafeAreaProvider>
        {/* 새 버전을 다 받아 두면 아래에 '다시 시작' 띠 */}
        <UpdateReadyBanner />
        {/* 스토어에 새 버전이 나왔으면 홈 아래에 띠로 권한다 (막지는 않는다) */}
        <StoreUpdateNotice />
        {/* 오랜만에 돌아왔으면 버킷리스트가 그대로 있다고 한 번 */}
        <WelcomeBackNotice />
        {/* '하고 싶어요'를 누른 뒤 날짜를 정해 볼지 묻는 토스트와 날 고르는 창 */}
        <WantAskHost />
        {/* 매년 하기를 해냈을 때: 다음 해 기념일에도 넣을지 */}
        <NextYearHost />
        {/* 담았어요·해냈어요 같은 짧은 알림 */}
        <ToastHost />
        {/* 팝업도 테마 변수 안에 둬야 테마색·바탕색을 따라간다 */}
        {/* showAlert 팝업 (기본 Alert 대신) */}
        <DialogHost />
        {/* 설치된 빌드가 너무 오래됐으면 스토어 업데이트 안내 */}
        <VersionGate />
      </View>
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
    </ThemeProvider>
  );
}
