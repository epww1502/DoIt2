/**
 * 기념일 편지: 어느 날에 열리는지, 어떤 편지지인지. 계산만 해서 테스트할 수 있다.
 * 편지는 그날 아침 9시(한국 시각)에 열린다. 서버가 같은 시각을 따로 계산해서 막으므로
 * (supabase/migrations/20261227180000_anniversary_letters.sql) 여기 것은 안내와 버튼에만 쓴다.
 */
import dayjs from 'dayjs';

import { upcomingDates } from './dates';
import type { Anniversary } from './types';

export const MAX_LETTER = 1000;
/** 기념일 이름표 칸의 길이 (하루에 여러 이름이 겹치면 길어진다) */
const MAX_LABEL = 60;
const MAX_NAME = 40;

export type PaperKey = 'line' | 'grid' | 'heart' | 'leaf' | 'kraft' | 'night';

export type Paper = {
  key: PaperKey;
  label: string;
  bg: string;
  ink: string;
  /** 줄이 있는 편지지의 줄 색 */
  rule?: string;
  /** 짝이 되는 봉투: 앞면, 뚜껑, 안쪽, 선, 도장 */
  envelope: {
    front: string;
    flap: string;
    inside: string;
    line: string;
    seal: string;
  };
};

export const PAPERS: Paper[] = [
  {
    key: 'line',
    label: '줄 노트',
    bg: '#FFFDF8',
    ink: '#2F2B28',
    rule: '#EFE4D6',
    envelope: {
      front: '#FFF8EC',
      flap: '#FBEFDB',
      inside: '#EBD7B8',
      line: '#DDBF93',
      seal: '#E8507A',
    },
  },
  {
    key: 'grid',
    label: '모눈',
    bg: '#FBFCFF',
    ink: '#2F2B28',
    envelope: {
      front: '#EDF3FD',
      flap: '#DFE9FA',
      inside: '#BFD2F0',
      line: '#94B3E2',
      seal: '#3182F6',
    },
  },
  {
    key: 'heart',
    label: '하트',
    bg: '#FFF1F5',
    ink: '#4A1B2C',
    envelope: {
      front: '#FFF1F5',
      flap: '#FFE3EC',
      inside: '#F9C6D5',
      line: '#F4A3BC',
      seal: '#E8507A',
    },
  },
  {
    key: 'leaf',
    label: '잎사귀',
    bg: '#F1F7EA',
    ink: '#26351A',
    envelope: {
      front: '#EDF5E3',
      flap: '#DFECCF',
      inside: '#BFD6A6',
      line: '#9DBD7D',
      seal: '#4F7F2B',
    },
  },
  {
    key: 'kraft',
    label: '크라프트',
    bg: '#EAD9BF',
    ink: '#3B2B1C',
    envelope: {
      front: '#DDC5A1',
      flap: '#D2B68D',
      inside: '#B08F62',
      line: '#A07F52',
      seal: '#8A3B2A',
    },
  },
  {
    key: 'night',
    label: '밤하늘',
    bg: '#232A4D',
    ink: '#F4F1FF',
    envelope: {
      front: '#2F3868',
      flap: '#3A4479',
      inside: '#161B36',
      line: '#6470AE',
      seal: '#F2C14E',
    },
  },
];

/** 더 새 버전이 만든 모르는 편지지면 줄 노트로 */
export const paperOf = (key: string | null | undefined) =>
  PAPERS.find((p) => p.key === key) ?? PAPERS[0];

export type Letter = {
  id: string;
  spaceId: string;
  anniversaryId: string;
  author: string;
  /** 열리는 날 (YYYY-MM-DD) */
  day: string;
  /** '1주년' */
  label: string;
  body: string;
  paper: string;
  photoPath: string | null;
  toName: string;
  fromName: string | null;
};

const KST_MS = 9 * 60 * 60 * 1000;

/** 한국 날짜로 오늘. 편지는 어느 나라에서 써도 한국 시각으로 열린다 */
export const koreanDay = (now: number) =>
  new Date(now + KST_MS).toISOString().slice(0, 10);

/** 그날 한국 아침 9시 = 그날 0시(UTC) */
export const opensAt = (day: string) => Date.parse(`${day}T00:00:00Z`);

export const isOpen = (letter: Pick<Letter, 'day'>, now: number) =>
  opensAt(letter.day) <= now;

export const dayName = (day: string) => dayjs(day).format('M월 D일');

/** '1월 12일 아침 9시에 열려요' */
export function opensText(day: string, now: number) {
  return isOpen({ day }, now)
    ? '보내면 바로 열려요'
    : `${dayName(day)} 아침 9시에 열려요`;
}

/** 이번에 쓰는 편지가 열릴 날: 오늘부터 가장 가까운 날. 이미 보낸 날은 건너뛴다 */
export function letterTarget(
  a: Pick<Anniversary, 'kind' | 'title' | 'date' | 'rules'>,
  now: number,
  sentDays: string[] = []
) {
  const next = upcomingDates(a, koreanDay(now), sentDays.length + 1).find(
    (d) => !sentDays.includes(d.date)
  );
  return next
    ? { day: next.date, label: next.label.slice(0, MAX_LABEL) }
    : null;
}

/** 봉투에 넣은 뒤 기념일 날짜가 바뀌어, 편지가 열리는 날이 더는 그 기념일이 아닌지 */
export function isStray(
  letter: Pick<Letter, 'day'>,
  a: Pick<Anniversary, 'kind' | 'title' | 'date' | 'rules'>
) {
  return upcomingDates(a, letter.day, 1)[0]?.date !== letter.day;
}

/** 빈 줄이 너무 길게 이어지면 줄이고 앞뒤 빈 곳을 뗀다 */
export const cleanBody = (text: string) =>
  text
    .replace(/\r\n?/g, '\n')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();

/** 받는 사람. 둘이면 그 사람 이름, 여럿이면 모두 */
export function recipientName(others: { nickname: string | null }[]) {
  if (others.length > 1) return '모두';
  return others[0]?.nickname?.trim().slice(0, MAX_NAME) || '너';
}

/** 쓴 사람. 이 공간에서 프로필을 숨겼으면 적지 않는다 */
export function senderName(
  me: { nickname: string | null; show_profile: boolean } | undefined
) {
  if (!me?.show_profile) return null;
  return me.nickname?.trim().slice(0, MAX_NAME) || null;
}

/** '민호가', '지민이'. 한글이 아니면 이름만 */
export function fromText(name: string) {
  const code = name.charCodeAt(name.length - 1) - 0xac00;
  if (code < 0 || code >= 11172) return name;
  return `${name}${code % 28 === 0 ? '가' : '이'}`;
}

// ── 그리기 ──

/** 편지의 모든 줄은 이 높이의 칸에 맞는다. 그래서 어디서 잘라도 글자가 잘리지 않는다 */
export const LINE = 34;

/** 저장할 때 한 장에 담는 줄 수 */
export const PDF_LINES = 17;
/** 긴 이미지: 이보다 길면 나눈다 (너무 긴 그림은 폰이 만들지 못한다) */
export const IMAGE_LINES = 90;

/** 전체 줄 수를 장마다 나눈다: [{ from, lines }] */
export function splitLines(total: number, perSheet: number, full: boolean) {
  const count = Math.max(1, Math.ceil(total / perSheet));
  return Array.from({ length: count }, (_, i) => ({
    from: i * perSheet,
    // 이미지의 마지막 장은 남은 만큼만, PDF는 모두 같은 크기
    lines: full
      ? perSheet
      : Math.min(perSheet, Math.max(1, total) - i * perSheet),
  }));
}
