import AsyncStorage from '@react-native-async-storage/async-storage';
import dayjs from 'dayjs';

import { defaultRules } from '@/lib/anniversary/dates';
import type { Anniversary } from '@/lib/anniversary/types';
import { reminderSources } from '@/lib/reminderSources';
import { refreshInBackground } from '@/lib/reminderSync';
import { useAnniversaryStore } from '@/store/useAnniversaryStore';
import { useBucketStore } from '@/store/useBucketStore';
import { useSettingsStore } from '@/store/useSettingsStore';

const mockSession = jest.fn();
const mockSelect = jest.fn();
const mockSchedule = jest.fn();
const mockCancel = jest.fn();
const mockScheduled = jest.fn();
const mockGranted = jest.fn();

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual(
    '@react-native-async-storage/async-storage/jest/async-storage-mock'
  )
);
jest.mock('@/lib/supabase/client', () => ({
  isSupabaseConfigured: true,
  supabase: {
    auth: { getSession: () => mockSession() },
    from: () => ({ select: () => mockSelect() }),
  },
}));
jest.mock('@/lib/push', () => ({
  isPushSupported: () => true,
  setupNotificationHandler: async () => {},
  loadNotifications: async () => ({
    getPermissionsAsync: async () => ({ granted: mockGranted() }),
    getAllScheduledNotificationsAsync: async () => mockScheduled(),
    cancelScheduledNotificationAsync: async (id: string) => mockCancel(id),
    scheduleNotificationAsync: async (req: unknown) => mockSchedule(req),
    setNotificationChannelAsync: async () => {},
    AndroidImportance: {},
    SchedulableTriggerInputTypes: { DATE: 'date' },
  }),
}));

const date = dayjs().subtract(1, 'year').add(20, 'day').format('YYYY-MM-DD');
const ann: Anniversary = {
  id: 'a',
  kind: 'birthday',
  title: '지우 생일',
  date,
  rules: defaultRules('birthday', date),
  remind: ['morning'],
  pinned: false,
  createdAt: '',
};
const row = { ...ann, id: 'b', space_id: 's', created_at: '' };
const names = () =>
  mockSchedule.mock.calls.map(([r]) => ({
    id: r.identifier.split(':').slice(0, 2).join(':'),
    title: r.content.title,
  }));

beforeEach(() => {
  jest.clearAllMocks();
  mockScheduled.mockReturnValue([]);
  mockGranted.mockReturnValue(true);
  mockSession.mockResolvedValue({ data: { session: { user: {} } } });
  mockSelect.mockResolvedValue({ data: [row], error: null });
  useAnniversaryStore.setState({ bySpace: { s: [ann] } });
  useSettingsStore.setState({
    knownSpaces: [{ id: 's', name: '우리 둘', emoji: '💑' }],
    weekendReminder: false,
    specialDays: false,
  });
});

describe('화면 없이 깨어나 알림 다시 걸기', () => {
  it('상대가 넣은 기념일을 받아 공간 이름으로 건다', async () => {
    await refreshInBackground();
    expect(names()).toContainEqual({ id: 'ann:b', title: '💑 우리 둘' });
  });

  it('로그인이 없으면 받지 않고, 받아 둔 기념일로 건다', async () => {
    mockSession.mockResolvedValue({ data: { session: null } });
    await refreshInBackground();
    expect(mockSelect).not.toHaveBeenCalled();
    expect(names()).toContainEqual({ id: 'ann:a', title: '💑 우리 둘' });
  });

  it('인터넷이 안 되면 받아 둔 것으로 건다', async () => {
    mockSelect.mockResolvedValue({
      data: null,
      error: { message: 'Network request failed' },
    });
    await refreshInBackground();
    expect(names()).toContainEqual({ id: 'ann:a', title: '💑 우리 둘' });
  });

  it('계획에 있는 예약은 지우지 않고 빠진 것만 지운다', async () => {
    await refreshInBackground();
    const id = mockSchedule.mock.calls[0][0].identifier;
    mockScheduled.mockReturnValue([
      { identifier: id },
      { identifier: 'ann:gone:2027-01-01:day' },
      { identifier: 'other' },
    ]);
    await refreshInBackground();
    expect(mockCancel.mock.calls).toEqual([['ann:gone:2027-01-01:day']]);
  });

  it('알림 권한이 없다고 나오면 예약을 그대로 둔다', async () => {
    mockGranted.mockReturnValue(false);
    mockScheduled.mockReturnValue([{ identifier: 'ann:a:2027-01-01:day' }]);
    await refreshInBackground();
    expect(mockCancel).not.toHaveBeenCalled();
    expect(mockSchedule).not.toHaveBeenCalled();
  });

  it('저장해 둔 목록을 다 읽기 전에는 예약을 건드리지 않는다', async () => {
    let finish = (_: string | null) => {};
    jest.mocked(AsyncStorage.getItem).mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    const reading = useBucketStore.persist.rehydrate();
    const run = refreshInBackground();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(mockScheduled).not.toHaveBeenCalled();
    finish(null);
    await reading;
    await run;
    expect(mockScheduled).toHaveBeenCalled();
  });
});

describe('알림을 걸 공간', () => {
  const sources = (complete: boolean) =>
    reminderSources({
      localKey: 'local',
      spaceId: null,
      items: [],
      cache: { left: [] },
      anniversaries: {},
      spaces: [],
      complete,
    }).map((s) => s.title);

  it('나간 공간은 빼고, 공간 목록을 아직 모르면 넣는다', () => {
    expect(sources(true)).toEqual(['📱 나만 보기']);
    expect(sources(false)).toEqual(['DoIt2', '📱 나만 보기']);
  });
});
