import { Tabs } from 'expo-router';

import {
  BlurTargetScreen,
  BlurTargetsProvider,
} from '@/components/atoms/Glass';
import { TabBar, useTabBarHeight } from '@/components/TabBar';
import { TabBarSpaceContext } from '@/hooks/useTabBarSpace';

export default function TabLayout() {
  return (
    <TabBarSpaceContext.Provider value={useTabBarHeight()}>
      <BlurTargetsProvider>
        <Tabs
          screenOptions={{ headerShown: false }}
          // 안드로이드에서 탭바가 흐릴 수 있게 탭 화면마다 감싼다
          screenLayout={({ route, children }) => (
            <BlurTargetScreen routeKey={route.key}>{children}</BlurTargetScreen>
          )}
          tabBar={(props) => <TabBar {...props} />}
        >
          <Tabs.Screen name="index" options={{ title: '목록' }} />
          <Tabs.Screen name="done" options={{ title: '일지' }} />
          <Tabs.Screen name="pick" options={{ title: '추천' }} />
          <Tabs.Screen name="settings" options={{ title: '설정' }} />
        </Tabs>
      </BlurTargetsProvider>
    </TabBarSpaceContext.Provider>
  );
}
