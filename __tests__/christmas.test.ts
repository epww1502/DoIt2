import {
  celebrateChristmas,
  christmasNoticeDue,
  christmasNoticeKey,
  isChristmasSeason,
  openedForSomething,
  useCelebration,
} from '@/lib/christmas';

const kst = (text: string) => new Date(`${text}+09:00`);

describe('크리스마스 기간 (한국 날짜)', () => {
  it('12월 25일까지 켜지고 26일 0시에 저절로 꺼진다', () => {
    expect(isChristmasSeason(kst('2026-11-30T23:59:59'))).toBe(false);
    expect(isChristmasSeason(kst('2026-12-20T12:00:00'))).toBe(true);
    expect(isChristmasSeason(kst('2026-12-25T23:59:59'))).toBe(true);
    expect(isChristmasSeason(kst('2026-12-26T00:00:00'))).toBe(false);
  });

  it('눈은 기간 안에서만 내린다', () => {
    useCelebration.setState({ startedAt: 0 });
    celebrateChristmas(kst('2026-12-26T00:00:00'));
    expect(useCelebration.getState().startedAt).toBe(0);
    const now = kst('2026-12-25T10:00:00');
    celebrateChristmas(now);
    expect(useCelebration.getState().startedAt).toBe(now.getTime());
  });
});

describe('앱을 열 때 뜨는 크리스마스 안내', () => {
  it('21일 0시부터 25일 끝까지만 뜬다', () => {
    expect(christmasNoticeDue(kst('2026-12-20T23:59:59'), [])).toBe(false);
    expect(christmasNoticeDue(kst('2026-12-21T00:00:00'), [])).toBe(true);
    expect(christmasNoticeDue(kst('2026-12-25T23:59:59'), [])).toBe(true);
    expect(christmasNoticeDue(kst('2026-12-26T00:00:00'), [])).toBe(false);
  });

  it('한 번 닫으면 그해에는 다시 뜨지 않는다. 홈 카드를 닫은 것과는 따로다', () => {
    const now = kst('2026-12-21T09:00:00');
    const closed = [christmasNoticeKey(now)];
    expect(christmasNoticeDue(now, closed)).toBe(false);
    expect(christmasNoticeDue(kst('2026-12-24T09:00:00'), closed)).toBe(false);
    expect(christmasNoticeDue(now, ['xmas:2026'])).toBe(true);
    expect(christmasNoticeDue(kst('2027-12-21T09:00:00'), closed)).toBe(true);
  });

  it('링크·위젯·공유 주소로 열렸는지 가린다', () => {
    expect(openedForSomething(null)).toBe(false);
    expect(openedForSomething('exp://127.0.0.1:8081')).toBe(false);
    expect(openedForSomething('exp://127.0.0.1:8081/--/pick')).toBe(true);
    expect(openedForSomething('doit2://?from=widget')).toBe(true);
    expect(
      openedForSomething('https://doit2app.github.io/join.html?c=ABC')
    ).toBe(true);
  });
});
