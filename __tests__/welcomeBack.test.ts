import dayjs from 'dayjs';

import { cameBack } from '@/lib/welcomeBack';

const now = dayjs('2027-08-01T10:00:00+09:00');
const at = (day: string) => ({ at: `${day}T10:00:00+09:00`, userId: 'me' });

describe('오랜만에 돌아왔을 때', () => {
  it('다섯 달 넘게 안 열었을 때만', () => {
    expect(cameBack(at('2027-02-20'), 'me', now)).toBe(true);
    expect(cameBack(at('2027-03-02'), 'me', now)).toBe(false);
    expect(cameBack(null, 'me', now)).toBe(false);
  });

  it('그사이 새 계정이 됐으면 남아 있다고 하지 않는다', () => {
    expect(cameBack(at('2027-01-01'), 'new', now)).toBe(false);
  });
});
