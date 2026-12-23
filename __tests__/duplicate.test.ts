import { findDuplicate } from '@/lib/bucket/duplicate';
import type { BucketItem, PlaceInfo } from '@/lib/bucket/types';

const item = (extra: Partial<BucketItem>) =>
  ({
    id: 'a',
    title: '한강 피크닉',
    done: null,
    place: null,
    ...extra,
  }) as BucketItem;
const place = (kakaoId: string | null) => ({ kakaoId }) as PlaceInfo;

describe('이미 담아 뒀는지', () => {
  it('띄어쓰기가 달라도 같은 이름이면 찾는다', () => {
    const found = findDuplicate([item({})], { title: ' 한강피크닉 ' });
    expect(found?.by).toBe('title');
  });
  it('이름이 달라도 같은 가게면 찾는다', () => {
    const items = [item({ place: place('123') })];
    expect(
      findDuplicate(items, { title: '노을 보기', place: place('123') })?.by
    ).toBe('place');
  });
  it('해낸 것, 직접 적은 장소(번호 없음), 빈 제목은 세지 않는다', () => {
    const done = item({ done: { date: '2026-10-01' } as BucketItem['done'] });
    expect(findDuplicate([done], { title: '한강 피크닉' })).toBeNull();
    expect(
      findDuplicate([item({ place: place(null) })], {
        title: '',
        place: place(null),
      })
    ).toBeNull();
  });
});
