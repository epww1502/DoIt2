import { Tabs } from 'expo-router';

import { TabBar, useTabBarHeight } from '@/components/TabBar';
import { TabBarSpaceContext } from '@/hooks/useTabBarSpace';

export default function TabLayout() {
  return (
    <TabBarSpaceContext.Provider value={useTabBarHeight()}>
      <Tabs
        screenOptions={{ headerShown: false }}
        tabBar={(props) => <TabBar {...props} />}
      >
        <Tabs.Screen name="index" options={{ title: '목록' }} />
        <Tabs.Screen name="done" options={{ title: '일지' }} />
        <Tabs.Screen name="pick" options={{ title: '추천' }} />
        <Tabs.Screen name="settings" options={{ title: '설정' }} />
      </Tabs>
    </TabBarSpaceContext.Provider>
  );
}
