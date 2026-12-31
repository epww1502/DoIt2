/**
 * 폰 안에서 예약하는 알림 (서버 없이, 새 빌드 없이 동작한다).
 * - 목표 날짜: 항목마다 고른 시점(일주일 전 오전 10시, 하루 전 오후 8시, 당일 오전 9시)
 * - 주말 추천: 다가오는 금요일 오후 7시에 하나 추천, 함께 쓰는 공간은 같이 고르기로 (설정에서 끌 수 있다)
 * - 기념일: 기념일마다 고른 시점 (시각은 목표 날짜와 같다)
 * - 특별한 날: 설날·어버이날 같은 날 일주일 전 오전 10시 (설정에서 끌 수 있다)
 *
 * 항목이 바뀔 때마다 우리 예약(goal:·weekend:·ann:·day:)을 새 계획에 맞춘다.
 * 계획에 없는 것만 지우고 나머지는 같은 id로 덮어써서, 도중에 멈춰도 남은 알림이 사라지지 않는다.
 * 정확한 시각 권한(SCHEDULE_EXACT_ALARM) 없이 걸어서 몇 분 늦게 울릴 수 있다.
 */
import { Platform } from 'react-native';

import {
  isPushSupported,
  loadNotifications,
  setupNotificationHandler,
} from '@/lib/push';
import { specialDayOfEntry } from '@/lib/specialDays';
import type { LocalInboxEntry } from '@/store/useLocalInboxStore';

export { planReminders, type ReminderSource } from './reminderPlan';

const CHANNEL_ID = 'reminders';
const OUR_PREFIXES = ['goal:', 'weekend:', 'ann:', 'day:'];

/** 알림 권한이 있는지 (ask면 없을 때 물어본다) */
export async function ensureReminderPermission(ask: boolean) {
  if (!isPushSupported()) return false;
  const Notifications = await loadNotifications();
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!ask || !current.canAskAgain) return false;
  await setupNotificationHandler();
  await ensureChannel();
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** 알림 권한이 없지만 물어볼 수는 있는지 (이미 거절했거나 알림을 못 쓰는 앱이면 false) */
export async function canAskReminderPermission() {
  if (!isPushSupported()) return false;
  const Notifications = await loadNotifications();
  const current = await Notifications.getPermissionsAsync();
  return !current.granted && current.canAskAgain;
}

async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  const Notifications = await loadNotifications();
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: '목표 날짜·주말 추천·기념일',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

/**
 * 예약을 계획대로 다시 건다. 권한이 없으면 아무것도 걸지 않고 false.
 * 건 예약 목록(알림센터용)을 돌려준다.
 */
export async function applyReminders(
  plan: LocalInboxEntry[]
): Promise<LocalInboxEntry[] | null> {
  if (!isPushSupported()) return null;
  const Notifications = await loadNotifications();
  const { granted } = await Notifications.getPermissionsAsync();
  await setupNotificationHandler();

  // 계획에서 빠진 우리 예약만 지운다 (다른 알림은 건드리지 않는다)
  const keep = new Set(granted ? plan.map((e) => e.id) : []);
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const req of scheduled) {
    const id = (req as { identifier?: string }).identifier ?? '';
    if (!keep.has(id) && OUR_PREFIXES.some((p) => id.startsWith(p))) {
      await Notifications.cancelScheduledNotificationAsync(id);
    }
  }
  if (!granted || plan.length === 0) return granted ? [] : null;

  await ensureChannel();
  const placed: LocalInboxEntry[] = [];
  for (const entry of plan) {
    try {
      await Notifications.scheduleNotificationAsync({
        identifier: entry.id,
        content: {
          title: entry.title,
          body: entry.body,
          data: {
            spaceId: entry.spaceId,
            itemId: entry.itemId,
            kind: entry.kind,
            anniversaryId: entry.anniversaryId,
            specialDay: specialDayOfEntry(entry),
          },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: new Date(entry.at),
          channelId: CHANNEL_ID,
        },
      });
      placed.push(entry);
    } catch (e) {
      console.warn('[reminders] schedule failed', e);
    }
  }
  return placed;
}
