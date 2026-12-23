import { photoPathsIn } from '../supabase/functions/trash-cleanup/paths';

const SPACE = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const photo = (space: string, n: number) =>
  `${space}/0000000${n}-0000-4000-8000-000000000000.jpg`;

describe('휴지통 정리: 지울 사진 찾기', () => {
  it('항목, 기록, 사람별 평가의 사진을 모두 찾고 겹치면 하나로 센다', () => {
    const snapshot = {
      item: { photos: [photo(SPACE, 1)], done_photo_path: photo(SPACE, 2) },
      reviews: [
        { photos: [photo(SPACE, 3), photo(SPACE, 1)] },
        { photos: null },
      ],
    };
    expect(photoPathsIn(snapshot, SPACE).sort()).toEqual([
      photo(SPACE, 1),
      photo(SPACE, 2),
      photo(SPACE, 3),
    ]);
  });

  it('다른 공간이나 프로필 사진, 이상한 경로는 지우지 않는다', () => {
    const snapshot = {
      item: {
        photos: [
          photo(OTHER, 1),
          `avatars/${SPACE}/a.jpg`,
          `${SPACE}/../${photo(OTHER, 1)}`,
          `${SPACE}/`,
          SPACE,
        ],
        memo: `사진은 ${photo(SPACE, 1)} 여기`,
      },
    };
    expect(photoPathsIn(snapshot, SPACE)).toEqual([]);
  });
});
