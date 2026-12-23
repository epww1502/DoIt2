/** 새로 담으려는 것이 이미 담겨 있는지 찾기 */
import { normalize } from './search';
import type { BucketItem, PlaceInfo } from './types';

/**
 * 아직 안 한 것 중에 이름이 같거나(띄어쓰기·대소문자 무시) 같은 가게·장소로 담은 것.
 * 해낸 것은 또 담을 수 있으니 세지 않는다. 없으면 null
 */
export function findDuplicate(
  items: BucketItem[],
  input: { title: string; place?: PlaceInfo | null }
): { item: BucketItem; by: 'title' | 'place' } | null {
  const open = items.filter((it) => !it.done);
  const title = normalize(input.title);
  const sameTitle = title && open.find((it) => normalize(it.title) === title);
  if (sameTitle) return { item: sameTitle, by: 'title' };
  const kakaoId = input.place?.kakaoId;
  const samePlace = kakaoId && open.find((it) => it.place?.kakaoId === kakaoId);
  return samePlace ? { item: samePlace, by: 'place' } : null;
}
