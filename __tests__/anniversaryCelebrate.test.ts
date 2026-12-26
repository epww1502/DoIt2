import {
  celebrationText,
  isBigDay,
  pickCelebration,
} from '@/lib/anniversary/celebrate';
import type { Anniversary } from '@/lib/anniversary/types';
import type { BucketItem } from '@/lib/bucket/types';

function ann(extra: Partial<Anniversary>): Anniversary {
  return {
    id: 'a',
    kind: 'couple',
    title: '사귄 날',
    date: '2024-12-27',
    rules: [
      { type: 'days', n: 100 },
      { type: 'year' },
      { type: 'month', day: 27 },
    ],
    remind: [],
    pinned: false,
    createdAt: '2024-01-01T00:00:00Z',
    ...extra,
  };
}

const done = (id: string, date: string) =>
  ({ id, title: id, done: { date } }) as unknown as BucketItem;

describe('isBigDay', () => {
  it('N주년과 100일 단위는 큰 날', () => {
    expect(isBigDay(ann({}), '2026-12-27')).toBe(true); // 2주년
    expect(isBigDay(ann({}), '2025-04-05')).toBe(true); // 100일
  });
  it('달수와 시작한 날, 정기 모임은 아니다', () => {
    expect(isBigDay(ann({}), '2025-01-27')).toBe(false); // 1개월
    expect(isBigDay(ann({}), '2024-12-27')).toBe(false); // 1일
    expect(
      isBigDay(ann({ kind: 'meet', rules: [{ type: 'year' }] }), '2026-12-27')
    ).toBe(false);
  });
  it('생일은 해마다', () => {
    const b = ann({
      kind: 'birthday',
      title: '지우 생일',
      date: '1998-01-05',
      rules: [{ type: 'year' }],
    });
    expect(isBigDay(b, '2027-01-05')).toBe(true);
    expect(isBigDay(b, '2027-01-06')).toBe(false);
  });
});

describe('pickCelebration', () => {
  it('하나만, 맨 위에 둔 것 먼저', () => {
    const a = { item: ann({ id: 'x' }) };
    const b = { item: ann({ id: 'y', pinned: true }) };
    expect(pickCelebration([a, b], '2026-12-27')).toBe(b);
    expect(pickCelebration([a], '2026-12-28')).toBeNull();
  });
});

describe('celebrationText', () => {
  it('사귄 날: 함께한 날 수와 그동안 같이 해낸 것', () => {
    const t = celebrationText(
      ann({}),
      [
        done('p', '2025-05-01'),
        done('q', '2026-12-01'),
        done('old', '2024-01-01'),
      ],
      '2026-12-27',
      true
    );
    expect(t.label).toBe('2주년');
    expect(t.line).toBe('함께한 지 731일');
    expect(t.note).toEqual({
      before: '그동안 같이 버킷리스트 ',
      bold: '2개',
      after: '를 해냈어요',
    });
  });
  it('생일 나만 보기: 같이를 빼고 지난 1년만', () => {
    const b = ann({
      kind: 'birthday',
      title: '지우 생일',
      date: '1998-01-05',
      rules: [{ type: 'year' }],
    });
    const t = celebrationText(
      b,
      [done('p', '2026-03-01'), done('old', '2025-01-01')],
      '2027-01-05',
      false
    );
    expect(t.label).toBe('지우 생일');
    expect(t.line).toBe('생일 축하해요!');
    expect(t.note).toEqual({
      before: '지난 1년 동안 ',
      bold: '1개',
      after: '를 해냈어요',
    });
  });
  it('해낸 것이 없으면 정해 보자는 말', () => {
    const t = celebrationText(ann({}), [], '2026-12-27', true);
    expect(t.note).toEqual({ before: '오늘 뭐 할지 같이 정해 봐요' });
  });
});
