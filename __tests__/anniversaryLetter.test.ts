import {
  cleanBody,
  fromText,
  isOpen,
  isStray,
  koreanDay,
  letterTarget,
  opensAt,
  opensText,
  paperOf,
  PAPERS,
  recipientName,
  senderName,
  splitLines,
} from '@/lib/anniversary/letter';

const at = (iso: string) => Date.parse(iso);
const couple = {
  kind: 'couple' as const,
  title: '사귄 날',
  date: '2026-01-12',
  rules: [{ type: 'year' as const }],
};

describe('기념일 편지가 열리는 때', () => {
  it('한국 시각 아침 9시에 열린다', () => {
    expect(opensAt('2027-01-12')).toBe(at('2027-01-12T09:00:00+09:00'));
    expect(isOpen({ day: '2027-01-12' }, at('2027-01-12T08:59:59+09:00'))).toBe(
      false
    );
    expect(isOpen({ day: '2027-01-12' }, at('2027-01-12T09:00:00+09:00'))).toBe(
      true
    );
  });

  it('오늘은 한국 날짜로 센다', () => {
    expect(koreanDay(at('2027-01-11T23:30:00Z'))).toBe('2027-01-12');
    expect(koreanDay(at('2027-01-11T14:59:00Z'))).toBe('2027-01-11');
  });

  it('다가오는 가장 가까운 날에 열리게 쓴다. 그날 당일도 된다', () => {
    const day = { day: '2027-01-12', label: '1주년' };
    expect(letterTarget(couple, at('2026-12-27T12:00:00+09:00'))).toEqual(day);
    expect(letterTarget(couple, at('2027-01-12T20:00:00+09:00'))).toEqual(day);
    expect(opensText('2027-01-12', at('2027-01-12T20:00:00+09:00'))).toBe(
      '보내면 바로 열려요'
    );
  });

  it('이미 보낸 날은 건너뛴다', () => {
    expect(
      letterTarget(couple, at('2027-01-12T20:00:00+09:00'), ['2027-01-12'])
    ).toEqual({ day: '2028-01-12', label: '2주년' });
  });

  it('지난 한 번뿐인 날에는 쓸 수 없다', () => {
    expect(
      letterTarget({ ...couple, rules: [] }, at('2026-12-27T12:00:00+09:00'))
    ).toBeNull();
  });

  it('기념일 날짜가 바뀌면 옮길지 묻는다', () => {
    expect(isStray({ day: '2027-01-12' }, couple)).toBe(false);
    expect(
      isStray({ day: '2027-01-12' }, { ...couple, date: '2026-01-20' })
    ).toBe(true);
  });
});

describe('편지에 적는 것', () => {
  it('받는 사람: 둘이면 이름, 여럿이면 모두', () => {
    expect(recipientName([{ nickname: '지우' }])).toBe('지우');
    expect(recipientName([{ nickname: null }])).toBe('너');
    expect(recipientName([{ nickname: '지우' }, { nickname: '현우' }])).toBe(
      '모두'
    );
  });

  it('프로필을 숨겼으면 이름을 적지 않는다', () => {
    expect(senderName({ nickname: '민호', show_profile: true })).toBe('민호');
    expect(senderName({ nickname: '민호', show_profile: false })).toBeNull();
    expect(senderName(undefined)).toBeNull();
  });

  it('이름 뒤 조사', () => {
    expect(fromText('민호')).toBe('민호가');
    expect(fromText('지민')).toBe('지민이');
    expect(fromText('Min')).toBe('Min');
  });

  it('길게 이어진 빈 줄을 줄인다', () => {
    expect(cleanBody('  안녕\r\n\r\n\r\n\r\n\r\n잘 지내\n ')).toBe(
      '안녕\n\n\n잘 지내'
    );
  });

  it('모르는 편지지는 줄 노트로', () => {
    expect(paperOf('new-paper').key).toBe('line');
    expect(new Set(PAPERS.map((p) => p.envelope.front)).size).toBe(6);
  });
});

describe('저장할 때 나누기', () => {
  it('이미지는 마지막 장이 남은 만큼, PDF는 모두 같은 크기', () => {
    expect(splitLines(20, 90, false)).toEqual([{ from: 0, lines: 20 }]);
    expect(splitLines(100, 90, false)).toEqual([
      { from: 0, lines: 90 },
      { from: 90, lines: 10 },
    ]);
    expect(splitLines(20, 17, true)).toEqual([
      { from: 0, lines: 17 },
      { from: 17, lines: 17 },
    ]);
  });
});
