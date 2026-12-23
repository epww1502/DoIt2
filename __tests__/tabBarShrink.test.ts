import { nextShrink, type ShrinkState } from '@/lib/tabBarShrink';

const run = (offsets: number[], max = 1000) =>
  offsets.reduce<ShrinkState>((s, y) => nextShrink(s, y, max), {
    y: 0,
    shrunk: false,
  }).shrunk;

describe('탭바 작아지기', () => {
  it('내리면 작아지고 올리면 펼쳐진다', () => {
    expect(run([20, 60])).toBe(true);
    expect(run([20, 60, 300, 280])).toBe(false);
  });

  it('조금씩 천천히 움직여도 쌓이면 알아챈다', () => {
    expect(run([300, 297, 294, 291])).toBe(false);
  });

  it('살짝 흔들린 것은 무시한다', () => {
    expect(run([300, 296, 301])).toBe(true);
  });

  it('맨 위에서는 늘 펼친다', () => {
    expect(run([300, 10])).toBe(false);
    expect(run([-40])).toBe(false);
  });

  it('끝에서 튕겨 돌아와도 작은 채로 둔다', () => {
    expect(run([900, 1060, 1030, 1000])).toBe(true);
  });

  it('내릴 게 없는 짧은 목록에서는 작아지지 않는다', () => {
    expect(run([30, 60], -200)).toBe(false);
  });
});
