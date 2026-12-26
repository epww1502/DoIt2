/**
 * 해마다 오는 날 (설날·추석·어버이날처럼). 따로 넣지 않아도 다가오는 일정에 보이고 일주일 전에 알린다.
 * 저장하지 않고 그때그때 만든다. 음력 날은 기념일의 음력 규칙으로 해마다 양력 날을 찾는다
 */
import type { Anniversary } from './types';

type YearlyDay = {
  key: string;
  title: string;
  /** 기준 해(2000년)의 날. 음력 날이면 그 해 음력 그날을 양력으로 바꾼 날 */
  date: string;
  lunar?: boolean;
  /** 사귄 날이나 결혼 기념일을 넣어 둔 사람에게만 */
  couple?: boolean;
};

const YEARLY_DAYS: YearlyDay[] = [
  // 음력 1월 1일
  { key: 'seollal', title: '설날', date: '2000-02-05', lunar: true },
  { key: 'valentine', title: '발렌타인데이', date: '2000-02-14', couple: true },
  { key: 'whiteday', title: '화이트데이', date: '2000-03-14', couple: true },
  { key: 'children', title: '어린이날', date: '2000-05-05' },
  { key: 'parents', title: '어버이날', date: '2000-05-08' },
  // 음력 8월 15일
  { key: 'chuseok', title: '추석', date: '2000-09-12', lunar: true },
  { key: 'pepero', title: '빼빼로데이', date: '2000-11-11', couple: true },
  { key: 'christmas', title: '크리스마스', date: '2000-12-25' },
];

const PREFIX = 'yearly:';

function toAnniversary(day: YearlyDay): Anniversary {
  return {
    id: `${PREFIX}${day.key}`,
    kind: 'custom',
    title: day.title,
    date: day.date,
    rules: [day.lunar ? { type: 'lunar' } : { type: 'year' }],
    // 준비할 시간이 있게 일주일 전에만 (알림이 너무 많아지지 않게)
    remind: ['week'],
    pinned: false,
    createdAt: day.date,
    yearly: true,
  };
}

/** 보여줄 해마다 오는 날. 연인 기념일이 있으면 발렌타인데이 같은 날도 */
export function yearlyDays({ couple }: { couple: boolean }): Anniversary[] {
  return YEARLY_DAYS.filter((d) => couple || !d.couple).map(toAnniversary);
}

/** 연인 기념일(사귄 날·결혼)이 하나라도 있는지 */
export function hasCoupleDay(list: Anniversary[]) {
  return list.some((a) => a.kind === 'couple' || a.kind === 'wedding');
}

/** id로 찾기 ('이날 뭐 할까요?' 화면에서) */
export function findYearlyDay(id: string | undefined): Anniversary | null {
  if (!id?.startsWith(PREFIX)) return null;
  const day = YEARLY_DAYS.find((d) => `${PREFIX}${d.key}` === id);
  return day ? toAnniversary(day) : null;
}
