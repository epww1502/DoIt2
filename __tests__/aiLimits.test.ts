import {
  GLOBAL_DAILY_LIMIT,
  dailyLimit,
  shownQuota,
} from '../supabase/functions/ai/limits';

const withLeft = (left: number) => GLOBAL_DAILY_LIMIT - left;

test('전체 남은 횟수가 줄면 한 사람 한도도 줄어든다', () => {
  expect(dailyLimit(0)).toBe(10);
  expect(dailyLimit(withLeft(101))).toBe(10);
  expect(dailyLimit(withLeft(100))).toBe(5);
  expect(dailyLimit(withLeft(41))).toBe(5);
  expect(dailyLimit(withLeft(40))).toBe(2);
  expect(dailyLimit(withLeft(1))).toBe(2);
  expect(dailyLimit(withLeft(0))).toBe(0);
  expect(dailyLimit(withLeft(-3))).toBe(0);
});

test('보여 주는 남은 횟수는 실제로 쓸 수 있는 만큼이다', () => {
  expect(shownQuota(3, 3)).toEqual({ used: 3, limit: 10 });
  expect(shownQuota(3, withLeft(100))).toEqual({ used: 3, limit: 5 });
  // 줄어든 한도보다 이미 많이 썼으면 0번 남음
  expect(shownQuota(8, withLeft(100))).toEqual({ used: 8, limit: 8 });
  // 전체가 1번 남았으면 2번이라고 하지 않는다
  expect(shownQuota(0, withLeft(1))).toEqual({ used: 0, limit: 1 });
  expect(shownQuota(0, withLeft(0))).toEqual({ used: 0, limit: 0 });
});
