import { SPECIAL_DAY_ICON } from '@/constants/specialDayIcon';
import {
  mixUpcoming,
  type UpcomingAnniversary,
} from '@/lib/anniversary/upcoming';
import { buildUpcoming } from '@/lib/bucket/upcoming';
import { CATEGORIES_BY_KIND, type BucketItem } from '@/lib/bucket/types';
import { planReminders } from '@/lib/reminderPlan';
import {
  nextSpecialDate,
  SPECIAL_DAYS,
  specialDatesBetween,
  specialDayIdeas,
  upcomingSpecialDates,
} from '@/lib/specialDays';

const at = (s: string) => new Date(s).getTime();

describe('특별한 날', () => {
  it('설날과 추석은 해마다 음력으로 찾는다 (한국천문연구원 2027·2028년 달력자료)', () => {
    const dates = (key: string) =>
      specialDatesBetween('2027-01-01', '2028-12-31')
        .filter((d) => d.key === key)
        .map((d) => d.date);
    expect(dates('seollal')).toEqual(['2027-02-07', '2028-01-27']);
    expect(dates('chuseok')).toEqual(['2027-09-15', '2028-10-03']);
    expect(dates('daeboreum')).toEqual(['2027-02-21', '2028-02-10']);
    expect(dates('chobok')).toEqual(['2027-07-20', '2028-07-14']);
    expect(dates('dongji')).toEqual(['2027-12-22', '2028-12-21']);
    expect(dates('valentine')).toEqual(['2027-02-14', '2028-02-14']);
  });

  it('60일 안에 오는 것만 가까운 날부터', () => {
    expect(upcomingSpecialDates('2026-12-27').map((d) => d.title)).toEqual([
      '새해 첫날',
      '설날',
      '발렌타인데이',
      '정월대보름',
    ]);
  });

  it('알림에서 들어오면 다음에 오는 그날, 지났으면 다음 해', () => {
    expect(nextSpecialDate('seollal', '2027-02-07')?.date).toBe('2027-02-07');
    expect(nextSpecialDate('seollal', '2027-02-08')?.date).toBe('2028-01-27');
    // 다음 해에 더 늦게 오는 추석
    expect(nextSpecialDate('chuseok', '2027-09-16')?.date).toBe('2028-10-03');
    expect(nextSpecialDate('none', '2027-02-08')).toBeNull();
  });

  it('설날에는 떡국이 있고, 모든 날에 추천이 있고, 담은 것은 뺀다', () => {
    expect(specialDayIdeas('seollal', []).map((i) => i.title)).toContain(
      '떡국 끓여 먹기'
    );
    for (const d of SPECIAL_DAYS) {
      expect(specialDayIdeas(d.key, []).length).toBeGreaterThan(2);
    }
    expect(
      specialDayIdeas('seollal', ['떡국  끓여 먹기']).map((i) => i.title)
    ).not.toContain('떡국 끓여 먹기');
  });

  it('날마다 서로 다른 아이콘이 있다', () => {
    const icons = SPECIAL_DAYS.map((d) => SPECIAL_DAY_ICON[d.key]);
    expect(icons.every(Boolean)).toBe(true);
    expect(new Set(icons).size).toBe(SPECIAL_DAYS.length);
  });

  it('추천의 종류는 카테고리와 맞는다', () => {
    for (const d of SPECIAL_DAYS) {
      for (const idea of specialDayIdeas(d.key, [])) {
        expect(CATEGORIES_BY_KIND[idea.kind].map((c) => c.key)).toContain(
          idea.category
        );
      }
    }
  });

  it('일정 사이에 날짜순으로 끼우고, 시작한 기간은 오늘에 둔다', () => {
    const item = (id: string, date: string, until?: string) =>
      ({
        id,
        title: id,
        done: null,
        goal: { date, until },
      }) as never as BucketItem;
    const today = '2027-02-05';
    const upcoming = buildUpcoming(
      [item('a', '2027-02-03', '2027-02-06'), item('b', '2027-02-10')],
      today
    );
    const anniversary = {
      anniversary: { id: 'x', title: '우리 기념일' },
      date: '2027-02-14',
      label: '100일',
      planned: [],
    } as never as UpcomingAnniversary;
    const { groups, total } = mixUpcoming(
      upcoming,
      [anniversary],
      today,
      specialDatesBetween(today, '2027-02-14')
    );
    expect(
      groups.map((g) => [
        g.label,
        g.rows.map((r) =>
          r.type === 'item'
            ? r.item.id
            : r.type === 'special'
              ? r.special.title
              : r.type === 'anniversary'
                ? r.entry.label
                : r.items.length
        ),
      ])
    ).toEqual([
      ['오늘', ['a']],
      ['7일 안', ['설날', 'b']],
      ['이번 달', ['100일', '발렌타인데이']],
    ]);
    // 특별한 날은 담은 일정이 아니라서 수에는 세지 않는다
    expect(total).toBe(3);
  });

  it('일주일 전에 한 번만 알리고, 끄면 알리지 않는다', () => {
    const now = at('2027-01-20T09:00:00');
    const plan = planReminders([], { weekend: false, specialDays: true, now });
    expect(plan.map((r) => [r.id, r.at])).toEqual([
      ['day:seollal:2027-02-07', at('2027-01-31T10:00:00')],
      ['day:valentine:2027-02-14', at('2027-02-07T10:00:00')],
      ['day:daeboreum:2027-02-21', at('2027-02-14T10:00:00')],
      ['day:whiteday:2027-03-14', at('2027-03-07T10:00:00')],
      ['day:children:2027-05-05', at('2027-04-28T10:00:00')],
      ['day:parents:2027-05-08', at('2027-05-01T10:00:00')],
      ['day:couples:2027-05-21', at('2027-05-14T10:00:00')],
    ]);
    expect(planReminders([], { weekend: false, now })).toEqual([]);
  });

  it('표는 2050년까지 있고, 그 뒤는 날짜가 고정된 날만 나온다', () => {
    const keys = (y: number) =>
      specialDatesBetween(`${y}-01-01`, `${y}-12-31`).map((d) => d.key);
    expect(keys(2050)).toHaveLength(SPECIAL_DAYS.length);
    expect(keys(2051)).toContain('christmas');
    expect(keys(2051)).not.toContain('dongji');
  });

  it('삼겹살데이·구구데이·와인데이는 보이기만 하고 알리지 않는다', () => {
    const ids = ['2027-02-01', '2027-08-01', '2027-09-20'].flatMap((d) =>
      planReminders([], {
        weekend: false,
        specialDays: true,
        now: at(`${d}T09:00:00`),
      }).map((r) => r.id.split(':')[1])
    );
    expect(ids).toEqual(expect.arrayContaining(['whiteday', 'halloween']));
    for (const key of ['samgyeopsal', 'gugu', 'wine']) {
      expect(ids).not.toContain(key);
      expect(SPECIAL_DAYS.map((d) => d.key)).toContain(key);
    }
  });

  it('새해는 앱 안내가 따로 있어서 알림은 걸지 않는다', () => {
    const now = at('2026-12-20T09:00:00');
    const ids = planReminders([], {
      weekend: false,
      specialDays: true,
      now,
    }).map((r) => r.id);
    expect(ids.some((id) => id.includes('newyear'))).toBe(false);
  });
});
