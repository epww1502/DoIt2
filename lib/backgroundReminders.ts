/**
 * 앱을 열지 않아도 가끔(하루 한 번쯤) 깨어나 알림 예약을 이어 준다.
 * 언제 깨울지는 폰이 정한다. 아이폰은 앱을 위로 밀어 끄면 다시 열 때까지 깨우지 않는다.
 *
 * 화면 없이 깨어나면 라우트 파일을 읽지 않아서, 할 일을 앱의 시작 파일(index.js)에서 정해 둔다.
 */
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { isExpoGo } from '@/lib/utils';

const TASK = 'doit2-reminders';
const EVERY_MINUTES = 24 * 60;
/** 폰이 주는 시간을 넘기기 전에 스스로 마친다 */
const TIMEOUT_MS = 25_000;

if (Platform.OS !== 'web') {
  TaskManager.defineTask(TASK, async () => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      // 앱을 켤 때 느려지지 않게 깨어났을 때만 읽는다
      const { refreshInBackground } = await import('@/lib/reminderSync');
      await Promise.race([
        refreshInBackground(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS);
        }),
      ]);
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch (e) {
      console.warn('[reminders] background failed', e);
      return BackgroundTask.BackgroundTaskResult.Failed;
    } finally {
      clearTimeout(timer);
    }
  });
}

/** 깨워 달라고 폰에 맡긴다 (이미 맡겼으면 그대로) */
export async function registerBackgroundReminders() {
  if (Platform.OS === 'web' || isExpoGo()) return;
  try {
    const status = await BackgroundTask.getStatusAsync();
    if (status !== BackgroundTask.BackgroundTaskStatus.Available) return;
    await BackgroundTask.registerTaskAsync(TASK, {
      minimumInterval: EVERY_MINUTES,
    });
  } catch (e) {
    console.warn('[reminders] register failed', e);
  }
}
