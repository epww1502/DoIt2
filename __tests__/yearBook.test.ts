import { jpegInfo, jpegPdfWriter } from '@/lib/jpegPdf';
import type { BucketItem } from '@/lib/bucket/types';
import {
  BOOK_IMAGE_MAX_HEIGHT,
  BOOK_PAGE_HEIGHT,
  buildYearBook,
  sheetHeight,
  type BookSheet,
} from '@/lib/bucket/yearBook';
import { recapColor, recapTheme } from '@/lib/bucket/recapTheme';
import { recapCardYear } from '@/lib/bucket/yearRecap';

/** 1월부터 12월까지 고르게 퍼진, 날짜순 기록 n개 */
function records(n: number): BucketItem[] {
  return Array.from({ length: n }, (_, i) => {
    const month = Math.floor((i * 12) / n) + 1;
    return {
      id: `${i}`,
      title: `${i}번째`,
      category: 'trip',
      done: { date: `2026-${String(month).padStart(2, '0')}-10`, rating: 4 },
    } as BucketItem;
  });
}

const idsOf = (sheets: BookSheet[]) =>
  sheets.flatMap((s) =>
    s.lines.flatMap((l) => (l.kind === 'items' ? l.items.map((i) => i.id) : []))
  );

describe('한 해 전체 모으기 쪽 나누기', () => {
  it.each([1, 2, 3, 8, 9, 36, 37, 120, 365, 1000])(
    '%i개: 빠지거나 겹치는 것 없이 순서대로, 높이를 넘지 않고 담는다',
    (n) => {
      const items = records(n);
      const book = buildYearBook({ items });
      for (const [sheets, max] of [
        [book.pages, BOOK_PAGE_HEIGHT],
        [book.images, BOOK_IMAGE_MAX_HEIGHT],
      ] as const) {
        expect(idsOf(sheets)).toEqual(items.map((i) => i.id));
        sheets.forEach((sheet, i) => {
          expect(sheetHeight(sheet, book.density)).toBeLessThanOrEqual(max);
          expect(sheet.lines.length).toBeGreaterThan(0);
          // 월 제목만 끝에 남지 않는다
          expect(sheet.lines[sheet.lines.length - 1].kind).toBe('items');
          expect(sheet.cover).toBe(i === 0);
          expect([sheet.page, sheet.pages]).toEqual([i + 1, sheets.length]);
        });
      }
    }
  );

  it('쪽이 꼭 맞게 찼을 때와 하나 넘칠 때', () => {
    // 같은 달 large: 첫 쪽에 두 개까지 들어간다
    const sameMonth = (n: number) =>
      records(n).map((it) => ({
        ...it,
        done: { ...it.done!, date: '2026-05-01' },
      }));
    expect(buildYearBook({ items: sameMonth(2) }).pages).toHaveLength(1);
    expect(buildYearBook({ items: sameMonth(3) }).pages).toHaveLength(2);
  });

  it('적으면 크게 한 쪽에, 120개는 이미지 한 장에, 아주 많으면 여러 장에', () => {
    const of = (n: number) => buildYearBook({ items: records(n) });
    expect(of(1)).toMatchObject({ density: 'single' });
    expect(of(1).pages).toHaveLength(1);
    expect(of(2).density).toBe('large');
    expect(of(2).pages).toHaveLength(1);
    expect(of(120).density).toBe('grid');
    expect(of(120).images).toHaveLength(1);
    expect(of(365).images.length).toBeGreaterThan(1);
  });
});

describe('홈의 돌아보기 안내', () => {
  const kst = (text: string) => new Date(`${text}+09:00`);

  it('12월 20일부터 1월 15일까지, 끝나가는 해만 권한다', () => {
    expect(recapCardYear(2026, kst('2026-12-19T23:59:59'))).toBeNull();
    expect(recapCardYear(2026, kst('2026-12-20T00:00:00'))).toBe(2026);
    expect(recapCardYear(2026, kst('2026-12-31T23:59:59'))).toBe(2026);
    expect(recapCardYear(2026, kst('2027-01-01T12:00:00'))).toBe(2026);
    expect(recapCardYear(2026, kst('2027-01-15T23:59:59'))).toBe(2026);
    expect(recapCardYear(2026, kst('2027-01-16T00:00:00'))).toBeNull();
  });

  it('지난해 기록이 없으면 막 시작한 새해를 권하지 않는다', () => {
    expect(recapCardYear(2027, kst('2027-01-05T12:00:00'))).toBeNull();
    expect(recapCardYear(null, kst('2026-12-25T12:00:00'))).toBeNull();
  });
});

describe('돌아보기의 모양', () => {
  const at = (text: string, year: number | null = 2026) =>
    recapTheme(year, new Date(`${text}+09:00`));

  it('20~25일 크리스마스, 26일부터 1월 15일까지 연말, 그 밖에는 테마색', () => {
    expect(at('2026-12-19T23:59:59')).toBe('plain');
    expect(at('2026-12-20T00:00:00')).toBe('xmas');
    expect(at('2026-12-25T23:59:59')).toBe('xmas');
    expect(at('2026-12-26T00:00:00')).toBe('yearend');
    expect(at('2027-01-15T23:59:59')).toBe('yearend');
    expect(at('2027-01-16T00:00:00')).toBe('plain');
    expect(at('2026-08-01T12:00:00')).toBe('plain');
  });

  it('막 시작한 새해나 기록이 없을 때는 꾸미지 않는다', () => {
    expect(at('2027-01-05T12:00:00', 2027)).toBe('plain');
    expect(at('2026-12-24T12:00:00', null)).toBe('plain');
    expect(recapColor('plain', '#123456')).toBe('#123456');
  });
});

describe('PDF 쓰기', () => {
  /** 크기만 있는 JPEG 머리 (APP0 뒤에 SOF0) */
  const jpeg = (width: number, height: number) =>
    new Uint8Array([
      0xff,
      0xd8,
      0xff,
      0xe0,
      0,
      4,
      1,
      2,
      0xff,
      0xc0,
      0,
      17,
      8,
      height >> 8,
      height & 255,
      width >> 8,
      width & 255,
      3,
      0,
      0,
      0,
      0,
      0,
      0,
    ]);

  it('JPEG에서 크기를 읽고, JPEG이 아니면 막는다', () => {
    expect(jpegInfo(jpeg(1080, 1527))).toEqual({
      width: 1080,
      height: 1527,
      channels: 3,
    });
    expect(() => jpegInfo(new Uint8Array([1, 2, 3]))).toThrow('not a JPEG');
  });

  it('색인(xref)이 모든 객체의 실제 자리를 가리킨다', () => {
    const writer = jpegPdfWriter('2026년');
    const chunks = [
      ...writer.start(),
      ...writer.addPage(jpeg(1080, 1527)),
      ...writer.addPage(jpeg(1080, 1527)),
      ...writer.finish(),
    ];
    const text = chunks
      .map((c) => Array.from(c, (b) => String.fromCharCode(b)).join(''))
      .join('');
    const start = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(start, start + 4)).toBe('xref');
    const rows = [...text.slice(start).matchAll(/(\d{10}) 00000 n/g)];
    expect(rows).toHaveLength(9);
    rows.forEach((row, i) => {
      const at = Number(row[1]);
      expect(text.slice(at).startsWith(`${i + 1} 0 obj`)).toBe(true);
    });
    expect(text).toContain('/Count 2');
    expect(text).toContain('/MediaBox [0 0 595.28 841.66]');
  });
});
