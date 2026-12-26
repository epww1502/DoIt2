import { upcomingDates } from '@/lib/anniversary/dates';
import { anniversaryIdeas } from '@/lib/anniversary/ideas';
import type { Anniversary } from '@/lib/anniversary/types';
import { upcomingAnniversaries } from '@/lib/anniversary/upcoming';
import {
  findYearlyDay,
  hasCoupleDay,
  yearlyDays,
} from '@/lib/anniversary/yearly';
import { planReminders } from '@/lib/reminderPlan';

const byTitle = (list: Anniversary[], title: string) =>
  list.find((a) => a.title === title)!;

describe('해마다 오는 날', () => {
  it('연인 기념일이 있을 때만 발렌타인데이 같은 날을 넣는다', () => {
    const titles = (couple: boolean) =>
      yearlyDays({ couple }).map((a) => a.title);
    expect(titles(false)).toEqual([
      '설날',
      '어린이날',
      '어버이날',
      '추석',
      '크리스마스',
    ]);
    expect(titles(true)).toContain('발렌타인데이');
    expect(titles(true)).toContain('빼빼로데이');
  });

  it('설날과 추석은 해마다 음력으로 날을 찾는다 (2027·2028년)', () => {
    const list = yearlyDays({ couple: false });
    const dates = (title: string) =>
      upcomingDates(byTitle(list, title), '2026-12-27', 2).map((o) => o.date);
    expect(dates('설날')).toEqual(['2027-02-07', '2028-01-27']);
    expect(dates('추석')).toEqual(['2027-09-15', '2028-10-03']);
    expect(dates('어버이날')).toEqual(['2027-05-08', '2028-05-08']);
  });

  it('이름은 몇 주년 없이 그날 이름 그대로', () => {
    const seollal = byTitle(yearlyDays({ couple: false }), '설날');
    expect(upcomingDates(seollal, '2026-12-27', 1)[0].label).toBe('설날');
  });

  it('넣어 둔 기념일을 밀어내지 않고 가장 가까운 하나만 더한다', () => {
    const birthday = (id: string, date: string): Anniversary => ({
      id,
      kind: 'birthday',
      title: id,
      date,
      rules: [{ type: 'year' }],
      remind: [],
      pinned: false,
      createdAt: '2024-01-01T00:00:00Z',
    });
    const own = [
      birthday('a', '1998-01-05'),
      birthday('b', '1998-01-10'),
      birthday('c', '1998-01-20'),
    ];
    const out = upcomingAnniversaries(
      [...own, ...yearlyDays({ couple: true })],
      [],
      '2026-12-27'
    );
    // 크리스마스는 지났고, 60일 안의 설날(2월 7일)과 발렌타인데이(2월 14일) 중 가까운 설날만
    expect(out.map((e) => e.anniversary.title)).toEqual([
      'a',
      'b',
      'c',
      '설날',
    ]);
  });

  it('id로 다시 찾는다 (저장하지 않으니까)', () => {
    expect(findYearlyDay('yearly:chuseok')?.title).toBe('추석');
    expect(findYearlyDay('yearly:none')).toBeNull();
    expect(findYearlyDay('abc')).toBeNull();
    expect(findYearlyDay(undefined)).toBeNull();
  });

  it('연인 기념일은 사귄 날이나 결혼으로 본다', () => {
    const a = findYearlyDay('yearly:seollal')!;
    expect(hasCoupleDay([a])).toBe(false);
    expect(hasCoupleDay([{ ...a, kind: 'wedding' }])).toBe(true);
  });

  it('모든 날에 그날에 맞춘 추천이 먼저 나온다', () => {
    for (const a of yearlyDays({ couple: true })) {
      const titles = anniversaryIdeas({
        kind: a.kind,
        id: a.id,
        day: '2027-02-07',
        existing: [],
        together: true,
        count: 4,
      }).map((s) => s.title);
      expect(titles).toHaveLength(4);
      expect(titles).not.toContain('기념일 케이크 직접 만들기');
    }
  });

  it('일주일 전에만 알린다', () => {
    const plan = planReminders(
      [
        {
          spaceId: null,
          title: 'DoIt2',
          items: [],
          anniversaries: yearlyDays({ couple: false }),
        },
      ],
      { weekend: false, now: new Date('2027-01-20T09:00:00+09:00').getTime() }
    );
    const seollal = plan.filter((r) => r.body.includes('설날'));
    expect(seollal).toHaveLength(1);
    expect(seollal[0].body).toBe('설날까지 일주일 남았어요');
  });
});
