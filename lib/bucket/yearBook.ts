/**
 * '한 해 전체 모으기'의 지면 나누기. 해낸 것을 월별로 줄 세우고, 긴 이미지와 PDF 쪽에 나눠 담는다.
 * 줄마다 높이가 정해져 있어서 화면에 그려 보지 않고도 어디서 나뉠지 안다.
 * 길이는 모두 폭 360을 기준으로 한 단위다 (그릴 때 폭에 맞춰 늘린다).
 */
import type { BucketItem } from './types';
import type { YearRecap } from './yearRecap';

export const BOOK_WIDTH = 360;
/** 내보내는 그림의 폭 (px) */
export const BOOK_PIXEL_WIDTH = 1080;
/** PDF 한 쪽 (A4 비율) */
export const BOOK_PAGE_HEIGHT = 509;
export const BOOK_COVER_HEIGHT = 214;
/** 쪽 맨 위 여백 (첫 쪽은 표지가 대신한다)과 맨 아래 쪽 번호 자리 */
export const BOOK_TOP = 16;
export const BOOK_FOOTER = 32;
export const BOOK_MONTH_HEIGHT = 28;
/**
 * 긴 이미지 한 장의 최대 높이 (1080px 폭에서 12,000px, 메모리 약 50MB).
 * 이보다 길면 이미지를 여러 장으로 나눈다
 */
export const BOOK_IMAGE_MAX_HEIGHT = 4000;

/**
 * 한 줄의 모양. 적으면 크게 보여 허전하지 않게, 많으면 촘촘하게
 * single(1개) → large(사진 크게, 소감까지) → row(한 줄에 하나) → grid(한 줄에 둘)
 */
export type BookDensity = 'single' | 'large' | 'row' | 'grid';

export const BOOK_LINE_HEIGHT: Record<BookDensity, number> = {
  single: 232,
  large: 102,
  row: 60,
  grid: 54,
};

export function bookDensity(total: number): BookDensity {
  if (total <= 1) return 'single';
  if (total <= 8) return 'large';
  if (total <= 36) return 'row';
  return 'grid';
}

export type BookLine =
  | { kind: 'month'; month: number; count: number }
  | { kind: 'items'; items: BucketItem[] };

export type BookSheet = {
  /** 맨 위에 한 해 요약을 얹는지 (첫 장만) */
  cover: boolean;
  lines: BookLine[];
  /** 1부터 */
  page: number;
  pages: number;
};

const lineHeight = (line: BookLine, density: BookDensity) =>
  line.kind === 'month' ? BOOK_MONTH_HEIGHT : BOOK_LINE_HEIGHT[density];

/** 해낸 것(날짜순)을 월 제목과 항목 줄로 */
export function bookLines(
  items: BucketItem[],
  density: BookDensity
): BookLine[] {
  const perLine = density === 'grid' ? 2 : 1;
  const months = new Map<number, BucketItem[]>();
  for (const item of items) {
    const month = Number(item.done!.date.slice(5, 7));
    months.set(month, [...(months.get(month) ?? []), item]);
  }
  const lines: BookLine[] = [];
  for (const [month, list] of months) {
    lines.push({ kind: 'month', month, count: list.length });
    for (let i = 0; i < list.length; i += perLine) {
      lines.push({ kind: 'items', items: list.slice(i, i + perLine) });
    }
  }
  return lines;
}

/** 줄들을 maxHeight 안에 들어가게 나눈다. 월 제목만 쪽 끝에 남기지 않는다 */
export function bookSheets(
  lines: BookLine[],
  density: BookDensity,
  maxHeight: number
): BookSheet[] {
  const groups: BookLine[][] = [[]];
  const room = () =>
    maxHeight -
    BOOK_FOOTER -
    (groups.length === 1 ? BOOK_COVER_HEIGHT : BOOK_TOP);
  let used = 0;
  lines.forEach((line, i) => {
    const height = lineHeight(line, density);
    const next = lines[i + 1];
    const needed =
      line.kind === 'month' && next
        ? height + lineHeight(next, density)
        : height;
    if (used + needed > room() && groups[groups.length - 1].length > 0) {
      groups.push([]);
      used = 0;
    }
    groups[groups.length - 1].push(line);
    used += height;
  });
  return groups.map((group, i) => ({
    cover: i === 0,
    lines: group,
    page: i + 1,
    pages: groups.length,
  }));
}

/** 내용만큼의 높이 (긴 이미지) */
export function sheetHeight(sheet: BookSheet, density: BookDensity) {
  return sheet.lines.reduce(
    (sum, line) => sum + lineHeight(line, density),
    (sheet.cover ? BOOK_COVER_HEIGHT : BOOK_TOP) + BOOK_FOOTER
  );
}

export type YearBook = {
  density: BookDensity;
  /** PDF 쪽들 (높이는 모두 BOOK_PAGE_HEIGHT) */
  pages: BookSheet[];
  /** 긴 이미지. 기록이 아주 많을 때만 두 장이 넘는다 */
  images: BookSheet[];
};

export function buildYearBook(recap: Pick<YearRecap, 'items'>): YearBook {
  const density = bookDensity(recap.items.length);
  const lines = bookLines(recap.items, density);
  return {
    density,
    pages: bookSheets(lines, density, BOOK_PAGE_HEIGHT),
    images: bookSheets(lines, density, BOOK_IMAGE_MAX_HEIGHT),
  };
}
