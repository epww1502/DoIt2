import type { BucketItem } from '@/lib/bucket/types';
import {
  ddayProps,
  memoryProps,
  nextProps,
  pickProps,
  togetherProps,
  widgetDays,
} from '@/lib/widgets/data';

const item = (id: string, extra: Partial<BucketItem> = {}): BucketItem =>
  ({
    id,
    title: `항목 ${id}`,
    kind: 'place',
    category: 'trip',
    setting: 'outdoor',
    location: '',
    place: null,
    memo: '',
    createdAt: `2026-11-0${id.length}T00:00:00.000Z`,
    done: null,
    ...extra,
  }) as BucketItem;

const TODAY = '2026-11-17';

describe('위젯에 넘길 값', () => {
  it('1년 전 오늘 기록이 있으면 추억으로 보여준다', () => {
    const items = [
      item('a', {
        title: '제주 협재 해변',
        done: { date: '2025-11-17', rating: 4, review: '노을이 예뻤다' },
      } as Partial<BucketItem>),
    ];
    expect(memoryProps(items, TODAY)).toEqual({
      label: '1년 전 오늘',
      title: '제주 협재 해변',
      stars: '★★★★☆',
      review: '노을이 예뻤다',
      url: 'doit2://item/a?from=widget',
    });
  });

  it('추억이 없으면 빈 값이고 누르면 앱 첫 화면으로 간다', () => {
    expect(memoryProps([item('a')], TODAY)).toMatchObject({
      label: '',
      url: 'doit2://?from=widget',
    });
  });

  it('가장 가까운 일정의 D-day를 그날 기준으로 센다', () => {
    const items = [
      item('a', {
        title: '가평 글램핑',
        goal: { date: '2026-11-29' },
      } as Partial<BucketItem>),
      item('bb', { goal: { date: '2026-12-25' } } as Partial<BucketItem>),
    ];
    expect(ddayProps(items, TODAY)).toMatchObject({
      dday: 'D-12',
      title: '가평 글램핑',
      date: '11월 29일',
      url: 'doit2://item/a?from=widget',
    });
    // 미리 만들어 두는 다음 날 치는 하루 줄어 있다
    expect(ddayProps(items, '2026-11-18').dday).toBe('D-11');
    expect(ddayProps(items, '2026-11-29').dday).toBe('D-DAY');
    // 그날이 지나면 다음 일정으로 넘어간다
    expect(ddayProps(items, '2026-11-30').dday).toBe('D-25');
  });

  it('일정이 없으면 빈 값', () => {
    expect(ddayProps([item('a')], TODAY).dday).toBe('');
  });

  it('다음에 할 것은 안 한 것만, 최근에 담은 것부터 4개와 남은 수', () => {
    const items = [
      item('a'),
      item('bb'),
      item('ccc'),
      item('dddd'),
      item('eeeee'),
      item('ffffff', {
        done: { date: '2026-11-01', rating: 5, review: '' },
      } as Partial<BucketItem>),
    ];
    const next = nextProps(items, TODAY);
    expect(next.items.map((i) => i.url)).toEqual([
      'doit2://item/eeeee?from=widget',
      'doit2://item/dddd?from=widget',
      'doit2://item/ccc?from=widget',
      'doit2://item/bb?from=widget',
    ]);
    expect(next.more).toBe(1);
  });

  it('긴 이름은 줄인다', () => {
    const next = nextProps([item('a', { title: '가'.repeat(40) })], TODAY);
    expect(next.items[0].title).toHaveLength(24);
    expect(next.items[0].title.endsWith('…')).toBe(true);
  });

  it('뽑기 후보는 안 한 것을 섞어서 넘긴다 (같은 것이 두 번 나오지 않는다)', () => {
    const items = Array.from({ length: 20 }, (_, i) => item(`i${i}`));
    let seed = 0;
    const picks = pickProps(items, TODAY, () => (seed = (seed + 0.37) % 1));
    expect(picks.picks).toHaveLength(12);
    expect(new Set(picks.picks.map((p) => p.url)).size).toBe(12);
    expect(picks.index).toBe(0);
    expect(pickProps([], TODAY).picks).toEqual([]);
  });

  it('며칠 치 날짜를 오늘부터 만든다', () => {
    expect(widgetDays('2026-12-30', 4)).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
  });
});

describe('위젯의 기념일', () => {
  const birthday = {
    id: 'b',
    kind: 'birthday',
    title: '지우 생일',
    date: '1998-11-20',
    rules: [{ type: 'year' }],
    remind: [],
    pinned: false,
    createdAt: '2026-01-01T00:00:00Z',
  } as const;
  const meet = {
    ...birthday,
    id: 'm',
    kind: 'meet',
    title: '독서 모임',
    date: '2026-01-01',
    rules: [{ type: 'week', every: 1, days: [3] }],
  } as const;
  const anns = (list: unknown[]) => ({
    list: list as never[],
    space: 'local',
  });

  it('D-day: 기념일이 더 가까우면 기념일 (정기 모임은 빼고)', () => {
    const items = [
      item('a', { goal: { date: '2026-11-25' } } as Partial<BucketItem>),
    ];
    expect(ddayProps(items, TODAY, anns([birthday, meet]))).toEqual({
      dday: 'D-3',
      title: '🎂 지우 생일',
      date: '11월 20일',
      url: 'doit2://anniversary/edit?id=b&space=local&from=widget',
    });
    // 일정이 더 가까우면 일정
    const sooner = [
      item('a', { goal: { date: '2026-11-18' } } as Partial<BucketItem>),
    ];
    expect(ddayProps(sooner, TODAY, anns([birthday])).title).toBe('항목 a');
  });

  it('다음에 할 것: 7일 안이면 맨 위 한 줄, 정한 것은 붙이고 밑에서 뺀다', () => {
    const plan = item('p', {
      title: '깜짝 파티',
      goal: { date: '2026-11-20' },
    } as Partial<BucketItem>);
    const props = nextProps([plan, item('x')], TODAY, anns([birthday]));
    expect(props.items.map((i) => i.title)).toEqual([
      '🎂 지우 생일 → 깜짝 파티',
      '항목 x',
    ]);
    // 기념일에 이었지만 다른 날로 잡은 것은 목록에도 그대로 보인다
    const day = plan.goal!.date;
    const weekend = {
      ...plan,
      goal: { ...plan.goal!, date: '2027-01-09' },
      anniversary: { id: 'b', date: day, label: '지우 생일', added: true },
    };
    expect(
      nextProps([weekend], TODAY, anns([birthday])).items.map((i) => i.title)
    ).toEqual(['🎂 지우 생일 → 깜짝 파티', '깜짝 파티']);
    // 8일 넘게 남았으면 올리지 않는다
    expect(
      nextProps([item('x')], '2026-11-01', anns([birthday])).items
    ).toHaveLength(1);
  });
});

describe('함께한 지 위젯', () => {
  const couple = {
    id: 'c',
    kind: 'couple',
    title: '우리 사귄 날',
    date: '2024-12-27',
    rules: [{ type: 'days', every: 100 }, { type: 'year' }],
    remind: [],
    pinned: false,
    createdAt: '2026-01-01T00:00:00Z',
  } as const;
  const wedding = {
    ...couple,
    id: 'w',
    kind: 'wedding',
    title: '결혼한 날',
    pinned: true,
  } as const;
  const anns = (list: unknown[]) => ({ list: list as never[], space: 'local' });

  it('사귄 날부터 센 날 수와 다음 큰 날', () => {
    expect(togetherProps('2026-12-27', anns([couple]))).toEqual({
      above: '함께한 지',
      count: '731',
      title: '우리 사귄 날',
      next: expect.stringContaining('D-'),
      url: 'doit2://anniversary/edit?id=c&space=local&from=widget',
    });
  });

  it('맨 위에 둔 것이 먼저, 없으면 빈 값', () => {
    expect(togetherProps('2026-12-27', anns([couple, wedding])).above).toBe(
      '결혼한 지'
    );
    expect(togetherProps('2026-12-27', anns([])).above).toBe('');
    // 아직 오지 않은 날은 세지 않는다
    expect(togetherProps('2024-12-01', anns([couple])).above).toBe('');
  });
});
