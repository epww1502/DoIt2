import { flipWidth } from '@/lib/bucket/flipWidth';

test('카드 뒤집기: 넓게 시작해 가운데서 거의 사라졌다가 다시 넓어진다', () => {
  expect(flipWidth(0)).toBe(1);
  expect(flipWidth(0.25)).toBeCloseTo(0.707, 2);
  expect(flipWidth(0.5)).toBe(0.01);
  expect(flipWidth(1)).toBe(1);
});
