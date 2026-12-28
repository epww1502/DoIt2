import { useAnniversaryStore } from '@/store/useAnniversaryStore';
import { LOCAL_KEY, useBucketStore } from '@/store/useBucketStore';
import { useSpaceStore } from '@/store/useSpaceStore';

/**
 * 공간 고르는 곳에 '나만 보기'(이 휴대폰에만 저장)를 보여줄지.
 * 새로 담는 것은 서버에 남게, 공간이 있고 '나만 보기'가 비어 있으면 숨긴다.
 * 남아 있는 것(휴지통 포함)이 있거나 지금 보고 있으면 그대로 보여준다.
 */
export function useShowLocal() {
  const noSpace = useSpaceStore((s) => s.spaces.length === 0);
  const inUse = useBucketStore(
    (s) =>
      s.spaceId === null ||
      (s.cache[LOCAL_KEY]?.length ?? 0) > 0 ||
      s.localTrash.length > 0
  );
  const anniversaries = useAnniversaryStore(
    (s) => (s.bySpace[LOCAL_KEY]?.length ?? 0) > 0
  );
  return noSpace || inUse || anniversaries;
}
