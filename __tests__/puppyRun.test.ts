import { hopCount, lapMs, puppyAt } from '@/lib/puppyRun';
import {
  describe as describeCode,
  rainIntensity,
  weatherSceneOf,
} from '@/lib/weather';

describe('뛰어다니는 강아지', () => {
  it('왼쪽 끝에서 오른쪽 끝까지 갔다가 바로 뒤돌아 온다', () => {
    expect(puppyAt(0)).toEqual({ x: 0, right: true });
    expect(puppyAt(0.25)).toEqual({ x: 0.5, right: true });
    expect(puppyAt(0.5)).toEqual({ x: 1, right: false });
    expect(puppyAt(0.75)).toEqual({ x: 0.5, right: false });
  });

  it('폭이 달라도 양 끝에서 땅을 딛는다', () => {
    for (const range of [0, 180, 291, 340, 700]) {
      const hops = hopCount(lapMs(range));
      expect(hops % 2).toBe(0);
      expect(Math.abs(Math.sin(0.5 * hops * Math.PI))).toBeCloseTo(0);
    }
  });
});

describe('비의 세기', () => {
  it('15분 동안 내린 양을 한 시간으로 바꿔서 본다', () => {
    expect(rainIntensity(0, 900)).toBe('light');
    expect(rainIntensity(0.2, 900)).toBe('light');
    expect(rainIntensity(0.3, 900)).toBe('normal');
    expect(rainIntensity(1.3, 900)).toBe('heavy');
    expect(rainIntensity(1.3, 3600)).toBe('normal');
  });
});

describe('날씨 그림', () => {
  it('날씨 코드마다 화면의 말과 같은 그림을 고른다', () => {
    const sceneOf = (code: number) => weatherSceneOf(describeCode(code));
    expect([71, 75, 85].map(sceneOf)).toEqual(['snow', 'snow', 'snow']);
    expect([51, 61, 81, 95].map(sceneOf)).toEqual([
      'rain',
      'rain',
      'rain',
      'rain',
    ]);
    expect([0, 2, 3, 45].map(sceneOf)).toEqual([null, null, null, null]);
  });
});
