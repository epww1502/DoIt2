import { recordDates, takenDay } from '@/lib/bucket/photoDate';

const TODAY = '2026-12-29';
const at = (value: unknown) =>
  takenDay({ DateTimeOriginal: value } as Record<string, unknown>, TODAY);

describe('사진 찍은 날', () => {
  it('찍은 날을 읽는다', () => {
    expect(at('2026:12:27 14:03:22')).toBe('2026-12-27');
    expect(takenDay({ DateTimeDigitized: '2026:12:26 01:00:00' }, TODAY)).toBe(
      '2026-12-26'
    );
  });

  it('저장하거나 고친 때(DateTime)는 찍은 날로 보지 않는다', () => {
    expect(takenDay({ DateTime: '2026:12:27 14:03:22' }, TODAY)).toBeNull();
  });

  it('없거나 이상한 날은 쓰지 않는다', () => {
    expect(takenDay(null, TODAY)).toBeNull();
    expect(at(undefined)).toBeNull();
    expect(at('0000:00:00 00:00:00')).toBeNull();
    expect(at('2026:02:31 10:00:00')).toBeNull();
    expect(at('1980:01:01 00:00:00')).toBeNull();
    expect(at('2026:12:30 00:00:00')).toBeNull();
  });
});

describe('기록 날짜로 바꾸기', () => {
  it('같은 날이면 하루', () => {
    expect(recordDates(['2026-12-27', '2026-12-27'])).toEqual({
      date: '2026-12-27',
      startDate: null,
    });
  });

  it('며칠에 걸쳐 찍었으면 기간 (고른 순서와 상관없이)', () => {
    expect(recordDates(['2026-12-27', '2026-12-25'])).toEqual({
      date: '2026-12-27',
      startDate: '2026-12-25',
    });
  });

  it('너무 벌어졌으면 가장 나중 날만', () => {
    expect(recordDates(['2026-10-01', '2026-12-27'])).toEqual({
      date: '2026-12-27',
      startDate: null,
    });
  });

  it('아는 날이 없으면 null', () => {
    expect(recordDates([])).toBeNull();
    expect(recordDates([null])).toBeNull();
    expect(recordDates([null, '2026-12-27'])).toEqual({
      date: '2026-12-27',
      startDate: null,
    });
  });
});
